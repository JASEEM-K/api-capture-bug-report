import { describe, expect, it, vi } from 'vitest';
import { downloadHtmlReport, generateBugReportHtml } from '../report';
import type { CapturedRequest, ReportMetadata } from '../types';

function makeRequest(overrides: Partial<CapturedRequest> = {}): CapturedRequest {
  return {
    id: 'req-1',
    timestamp: '2026-12-23T10:00:00.000Z',
    method: 'POST',
    url: 'https://api.example.com/v1/checkout',
    status: 502,
    statusText: 'Bad Gateway',
    resourceType: 'fetch',
    durationMs: 250,
    requestHeaders: [
      { name: 'Authorization', value: 'Bearer top-secret' },
      { name: 'X-Api-Key', value: 'api-secret' },
      { name: 'Content-Type', value: 'application/json' },
    ],
    queryString: [{ name: 'dryRun', value: 'true' }],
    requestBody: {
      text: '{"total":100}',
      mimeType: 'application/json',
      sizeBytes: 13,
      isBinary: false,
      isTruncated: false,
    },
    responseHeaders: [{ name: 'Set-Cookie', value: 'sid=xyz' }],
    responseBody: {
      text: '{"error":"upstream failed"}',
      mimeType: 'application/json',
      sizeBytes: 27,
      isBinary: false,
      isTruncated: false,
    },
    note: 'Expected 200 OK',
    ...overrides,
  };
}

const baseMetadata: ReportMetadata = {
  title: 'Checkout Failure',
  summary: 'Reproduced after clicking Pay Now.',
  redactSecrets: true,
  exportedAt: '2026-12-23T10:05:00.000Z',
};

describe('generateBugReportHtml', () => {
  it('produces a self-contained HTML document with no external scripts or stylesheets', () => {
    const html = generateBugReportHtml([makeRequest()], baseMetadata);
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).not.toMatch(/<script[^>]+src=/i);
    expect(html).not.toMatch(/<link[^>]+href="https?:/i);
    expect(html).toContain('Checkout Failure');
    expect(html).toContain('Reproduced after clicking Pay Now.');
    expect(html).toContain('1 selected request');
  });

  it('escapes HTML/XSS payloads across title, summary, url, headers, body, and note', () => {
    const xss = '<script>alert("xss")</script>';
    const html = generateBugReportHtml(
      [
        makeRequest({
          url: `https://api.example.com/${xss}`,
          note: xss,
          requestHeaders: [{ name: 'X-Custom', value: xss }],
          responseBody: {
            text: xss,
            mimeType: 'text/html',
            sizeBytes: xss.length,
            isBinary: false,
            isTruncated: false,
          },
        }),
      ],
      { ...baseMetadata, title: xss, summary: xss },
    );

    expect(html).not.toContain('<script>alert("xss")</script>');
    expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });

  it('redacts sensitive headers when redactSecrets is true and keeps raw when false', () => {
    const redacted = generateBugReportHtml([makeRequest()], {
      ...baseMetadata,
      redactSecrets: true,
    });
    expect(redacted).not.toContain('top-secret');
    expect(redacted).not.toContain('api-secret');
    expect(redacted).not.toContain('sid=xyz');
    expect(redacted).toContain('[REDACTED]');
    expect(redacted).toContain('Secrets redacted');

    const raw = generateBugReportHtml([makeRequest()], {
      ...baseMetadata,
      redactSecrets: false,
    });
    expect(raw).toContain('top-secret');
    expect(raw).toContain('api-secret');
    expect(raw).toContain('sid=xyz');
    expect(raw).toContain('Raw headers included (unredacted)');
  });

  it('renders ERR badge for status 0 and handles empty request lists', () => {
    const errHtml = generateBugReportHtml([makeRequest({ status: 0, statusText: '' })], baseMetadata);
    expect(errHtml).toContain('status-0');
    expect(errHtml).toContain('>ERR<');

    const emptyHtml = generateBugReportHtml([], { ...baseMetadata, title: '' });
    expect(emptyHtml).toContain('<title>API Bug Report</title>');
    expect(emptyHtml).toContain('0 selected requests');
  });

  it('renders status badge classes for 2xx, 3xx, 4xx, and 5xx', () => {
    const html = generateBugReportHtml(
      [
        makeRequest({ id: '1', status: 200 }),
        makeRequest({ id: '2', status: 302 }),
        makeRequest({ id: '3', status: 404 }),
        makeRequest({ id: '4', status: 500 }),
      ],
      baseMetadata,
    );
    expect(html).toContain('status-2xx');
    expect(html).toContain('status-3xx');
    expect(html).toContain('status-4xx');
    expect(html).toContain('status-5xx');
  });
});

describe('downloadHtmlReport', () => {
  it('creates a blob URL, clicks a download link with slugified filename, and revokes it', () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn(() => 'blob:mock-url');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    downloadHtmlReport('<html></html>', 'Checkout Bug #12!');

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    const anchor = clickSpy.mock.instances[0] as HTMLAnchorElement;
    expect(anchor.download).toMatch(/^checkout-bug-12-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.html$/);

    vi.advanceTimersByTime(1000);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');

    clickSpy.mockRestore();
    vi.useRealTimers();
  });
});
