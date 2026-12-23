import { describe, expect, it } from 'vitest';
import {
  MAX_TEXT_BODY_BYTES,
  captureFromHarEntry,
  formatBodyForDisplay,
  formatBytes,
  isBinaryMimeType,
  isFetchOrXhr,
} from '../capture';
import type { CapturedRequest } from '../types';

function makeHarEntry(
  overrides: Partial<{
    method: string;
    url: string;
    status: number;
    statusText: string;
    time: number;
    startedDateTime: string;
    resourceType: string;
    requestHeaders: Array<{ name: string; value: string }>;
    responseHeaders: Array<{ name: string; value: string }>;
    queryString: Array<{ name: string; value: string }>;
    postData: chrome.devtools.network.Request['request']['postData'];
    responseContent: string;
    responseEncoding: string;
    responseMimeType: string;
    responseSize: number;
  }> = {},
): chrome.devtools.network.Request {
  const entry = {
    startedDateTime: overrides.startedDateTime ?? '2026-12-23T10:00:00.000Z',
    time: overrides.time ?? 42.6,
    _resourceType: overrides.resourceType,
    request: {
      method: overrides.method ?? 'GET',
      url: overrides.url ?? 'https://api.example.com/v1/items?page=1',
      headers: overrides.requestHeaders ?? [{ name: 'Accept', value: 'application/json' }],
      queryString: overrides.queryString ?? [{ name: 'page', value: '1' }],
      postData: overrides.postData,
    },
    response: {
      status: overrides.status ?? 200,
      statusText: overrides.statusText ?? 'OK',
      headers: overrides.responseHeaders ?? [{ name: 'Content-Type', value: 'application/json' }],
      content: {
        mimeType: overrides.responseMimeType ?? 'application/json',
        size: overrides.responseSize ?? 13,
      },
    },
    getContent: (cb: (content: string, encoding: string) => void) => {
      cb(overrides.responseContent ?? '{"ok":true}', overrides.responseEncoding ?? '');
    },
  };
  return entry as unknown as chrome.devtools.network.Request;
}

describe('isBinaryMimeType', () => {
  it('returns false for empty mime types and text formats', () => {
    expect(isBinaryMimeType('')).toBe(false);
    expect(isBinaryMimeType('text/plain; charset=utf-8')).toBe(false);
    expect(isBinaryMimeType('application/json')).toBe(false);
    expect(isBinaryMimeType('application/vnd.api+json')).toBe(false);
    expect(isBinaryMimeType('application/xml')).toBe(false);
    expect(isBinaryMimeType('application/problem+xml')).toBe(false);
    expect(isBinaryMimeType('application/javascript')).toBe(false);
    expect(isBinaryMimeType('application/x-www-form-urlencoded')).toBe(false);
    expect(isBinaryMimeType('application/graphql')).toBe(false);
  });

  it('returns true for binary prefixes and exact binary types', () => {
    expect(isBinaryMimeType('image/png')).toBe(true);
    expect(isBinaryMimeType('audio/mpeg')).toBe(true);
    expect(isBinaryMimeType('video/mp4')).toBe(true);
    expect(isBinaryMimeType('font/woff2')).toBe(true);
    expect(isBinaryMimeType('application/octet-stream')).toBe(true);
    expect(isBinaryMimeType('application/pdf; charset=binary')).toBe(true);
    expect(isBinaryMimeType('application/zip')).toBe(true);
    expect(isBinaryMimeType('application/gzip')).toBe(true);
    expect(isBinaryMimeType('application/wasm')).toBe(true);
  });
});

describe('formatBytes', () => {
  it('formats bytes, kilobytes, and megabytes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(1024 * 1024)).toBe('1.00 MB');
    expect(formatBytes(2.5 * 1024 * 1024)).toBe('2.50 MB');
  });
});

describe('formatBodyForDisplay', () => {
  it('describes binary bodies without returning text', () => {
    expect(
      formatBodyForDisplay({
        text: null,
        mimeType: 'image/png',
        sizeBytes: 2048,
        isBinary: true,
        isTruncated: false,
      }),
    ).toBe('[Binary content: image/png, 2.0 KB]');
  });

  it('returns empty string for empty or null text bodies', () => {
    expect(
      formatBodyForDisplay({
        text: '',
        mimeType: 'text/plain',
        sizeBytes: 0,
        isBinary: false,
        isTruncated: false,
      }),
    ).toBe('');
    expect(
      formatBodyForDisplay({
        text: null,
        mimeType: 'text/plain',
        sizeBytes: 0,
        isBinary: false,
        isTruncated: false,
      }),
    ).toBe('');
  });

  it('pretty-prints valid JSON and falls back cleanly for invalid JSON', () => {
    expect(
      formatBodyForDisplay({
        text: '{"a":1,"b":[2,3]}',
        mimeType: 'application/json',
        sizeBytes: 17,
        isBinary: false,
        isTruncated: false,
      }),
    ).toBe('{\n  "a": 1,\n  "b": [\n    2,\n    3\n  ]\n}');

    expect(
      formatBodyForDisplay({
        text: '{not json',
        mimeType: 'application/json',
        sizeBytes: 9,
        isBinary: false,
        isTruncated: false,
      }),
    ).toBe('{not json');
  });

  it('formats urlencoded bodies as key: value lines', () => {
    expect(
      formatBodyForDisplay({
        text: 'foo=bar&hello=world',
        mimeType: 'application/x-www-form-urlencoded',
        sizeBytes: 19,
        isBinary: false,
        isTruncated: false,
      }),
    ).toBe('foo: bar\nhello: world');
  });

  it('does not attempt JSON parsing when body is truncated', () => {
    const truncated = '{"a":1}\n\n[Truncated: body exceeded 1 MB]';
    expect(
      formatBodyForDisplay({
        text: truncated,
        mimeType: 'application/json',
        sizeBytes: MAX_TEXT_BODY_BYTES + 100,
        isBinary: false,
        isTruncated: true,
      }),
    ).toBe(truncated);
  });
});

describe('isFetchOrXhr', () => {
  const base: CapturedRequest = {
    id: 'req-1',
    timestamp: '2026-12-23T10:00:00.000Z',
    method: 'GET',
    url: 'https://api.example.com/test',
    status: 200,
    statusText: 'OK',
    resourceType: 'fetch',
    durationMs: 10,
    requestHeaders: [],
    queryString: [],
    requestBody: null,
    responseHeaders: [],
    responseBody: { text: '', mimeType: '', sizeBytes: 0, isBinary: false, isTruncated: false },
    note: '',
  };

  it('matches only fetch and xhr resource types', () => {
    expect(isFetchOrXhr({ ...base, resourceType: 'fetch' })).toBe(true);
    expect(isFetchOrXhr({ ...base, resourceType: 'xhr' })).toBe(true);
    expect(isFetchOrXhr({ ...base, resourceType: 'document' })).toBe(false);
    expect(isFetchOrXhr({ ...base, resourceType: 'script' })).toBe(false);
    expect(isFetchOrXhr({ ...base, resourceType: 'other' })).toBe(false);
  });
});

describe('captureFromHarEntry', () => {
  it('captures basic HAR fields and rounds durationMs', async () => {
    const result = await captureFromHarEntry(makeHarEntry({ resourceType: 'Fetch', time: 18.7 }));
    expect(result.id).toMatch(/^req-\d+-\d+$/);
    expect(result.method).toBe('GET');
    expect(result.status).toBe(200);
    expect(result.resourceType).toBe('fetch');
    expect(result.durationMs).toBe(19);
    expect(result.responseBody.text).toBe('{"ok":true}');
    expect(result.requestBody).toBeNull();
    expect(result.note).toBe('');
  });

  it('clamps negative duration to 0 and defaults missing resourceType to other', async () => {
    const result = await captureFromHarEntry(makeHarEntry({ time: -5, resourceType: undefined }));
    expect(result.durationMs).toBe(0);
    expect(result.resourceType).toBe('other');
  });

  it('marks base64 and binary responses as binary without storing raw payload', async () => {
    const base64Res = await captureFromHarEntry(
      makeHarEntry({
        responseContent: 'YWJjZA==',
        responseEncoding: 'base64',
        responseMimeType: 'application/octet-stream',
      }),
    );
    expect(base64Res.responseBody.isBinary).toBe(true);
    expect(base64Res.responseBody.text).toBeNull();
    expect(base64Res.responseBody.sizeBytes).toBe(6);

    const pngRes = await captureFromHarEntry(
      makeHarEntry({
        responseContent: 'rawbytes',
        responseEncoding: '',
        responseMimeType: 'image/png',
        responseSize: 1234,
      }),
    );
    expect(pngRes.responseBody.isBinary).toBe(true);
    expect(pngRes.responseBody.text).toBeNull();
    expect(pngRes.responseBody.sizeBytes).toBe(1234);
  });

  it('handles multipart postData params including file placeholders', async () => {
    const result = await captureFromHarEntry(
      makeHarEntry({
        method: 'POST',
        postData: {
          mimeType: 'multipart/form-data',
          params: [
            { name: 'title', value: 'bug' },
            { name: 'attachment', fileName: 'screen.png', contentType: 'image/png' },
          ],
        },
      }),
    );
    expect(result.requestBody).not.toBeNull();
    expect(result.requestBody?.mimeType).toBe('multipart/form-data');
    expect(result.requestBody?.text).toContain('"title"');
    expect(result.requestBody?.text).toContain('[File: screen.png]');
  });

  it('handles binary request postData text', async () => {
    const result = await captureFromHarEntry(
      makeHarEntry({
        method: 'POST',
        postData: {
          mimeType: 'application/pdf',
          text: '%PDF-1.7',
        },
      }),
    );
    expect(result.requestBody?.isBinary).toBe(true);
    expect(result.requestBody?.text).toBeNull();
  });

  it('truncates text bodies larger than MAX_TEXT_BODY_BYTES', async () => {
    const huge = 'x'.repeat(MAX_TEXT_BODY_BYTES + 2048);
    const result = await captureFromHarEntry(
      makeHarEntry({
        responseContent: huge,
        responseMimeType: 'text/plain',
      }),
    );
    expect(result.responseBody.isTruncated).toBe(true);
    expect(result.responseBody.sizeBytes).toBe(huge.length);
    expect(result.responseBody.text).toContain('[Truncated: body exceeded 1 MB');
  });

  it('handles empty response content cleanly', async () => {
    const result = await captureFromHarEntry(
      makeHarEntry({
        status: 204,
        statusText: 'No Content',
        responseContent: '',
        responseMimeType: 'text/plain',
      }),
    );
    expect(result.responseBody).toEqual({
      text: '',
      mimeType: 'text/plain',
      sizeBytes: 0,
      isBinary: false,
      isTruncated: false,
    });
  });
});
