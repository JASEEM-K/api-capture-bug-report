import { describe, expect, it } from 'vitest';
import { buildCurlCommand, redactHeaders } from '../redaction';
import type { CapturedRequest, HeaderEntry } from '../types';

function makeRequest(overrides: Partial<CapturedRequest> = {}): CapturedRequest {
  return {
    id: 'req-1',
    timestamp: '2026-12-23T10:00:00.000Z',
    method: 'POST',
    url: 'https://api.example.com/v1/orders',
    status: 500,
    statusText: 'Internal Server Error',
    resourceType: 'fetch',
    durationMs: 120,
    requestHeaders: [
      { name: ':method', value: 'POST' },
      { name: ':authority', value: 'api.example.com' },
      { name: 'Host', value: 'api.example.com' },
      { name: 'Content-Length', value: '18' },
      { name: 'Content-Type', value: 'application/json' },
      { name: 'Authorization', value: 'Bearer secret-token' },
      { name: 'X-API-Key', value: 'key-12345' },
    ],
    queryString: [],
    requestBody: {
      text: '{"item":"book\'s"}',
      mimeType: 'application/json',
      sizeBytes: 18,
      isBinary: false,
      isTruncated: false,
    },
    responseHeaders: [{ name: 'Set-Cookie', value: 'session=abc' }],
    responseBody: {
      text: '{"error":"boom"}',
      mimeType: 'application/json',
      sizeBytes: 16,
      isBinary: false,
      isTruncated: false,
    },
    note: '',
    ...overrides,
  };
}

describe('redactHeaders', () => {
  const sensitiveNames = [
    'Authorization',
    'authorization',
    'Cookie',
    'Set-Cookie',
    'Proxy-Authorization',
    'X-Api-Key',
    'Api-Key',
    'X-Auth-Token',
    'X-Csrf-Token',
    'X-Xsrf-Token',
  ];

  it('redacts all sensitive headers case-insensitively without mutating input', () => {
    const input: HeaderEntry[] = [
      ...sensitiveNames.map((name) => ({ name, value: 'secret' })),
      { name: 'Accept', value: 'application/json' },
      { name: 'X-Trace-Id', value: 'trace-123' },
    ];
    const snapshot = structuredClone(input);

    const output = redactHeaders(input, true);

    expect(input).toEqual(snapshot);
    for (const name of sensitiveNames) {
      expect(output.find((h) => h.name === name)?.value).toBe('[REDACTED]');
    }
    expect(output.find((h) => h.name === 'Accept')?.value).toBe('application/json');
    expect(output.find((h) => h.name === 'X-Trace-Id')?.value).toBe('trace-123');
  });

  it('returns headers unchanged when redactSecrets is false', () => {
    const input: HeaderEntry[] = [{ name: 'Authorization', value: 'Bearer raw' }];
    expect(redactHeaders(input, false)).toEqual(input);
  });
});

describe('buildCurlCommand', () => {
  it('omits -X for GET and escapes single quotes safely', () => {
    const curl = buildCurlCommand(
      makeRequest({
        method: 'GET',
        url: "https://api.example.com/search?q=it's",
        requestBody: null,
      }),
      true,
    );
    expect(curl).not.toContain('-X GET');
    expect(curl).toContain("'https://api.example.com/search?q=it'\\''s'");
    expect(curl).not.toContain('--data-raw');
  });

  it('skips HTTP/2 pseudo-headers, host, and content-length', () => {
    const curl = buildCurlCommand(makeRequest(), true);
    expect(curl).not.toContain(':method');
    expect(curl).not.toContain(':authority');
    expect(curl).not.toContain('Host:');
    expect(curl).not.toContain('Content-Length:');
  });

  it('redacts sensitive headers when enabled and includes raw values when disabled', () => {
    const redacted = buildCurlCommand(makeRequest(), true);
    expect(redacted).toContain("'Authorization: [REDACTED]'");
    expect(redacted).toContain("'X-API-Key: [REDACTED]'");
    expect(redacted).not.toContain('secret-token');
    expect(redacted).not.toContain('key-12345');

    const raw = buildCurlCommand(makeRequest(), false);
    expect(raw).toContain("'Authorization: Bearer secret-token'");
    expect(raw).toContain("'X-API-Key: key-12345'");
  });

  it('includes --data-raw for non-binary request bodies and omits it for binary bodies', () => {
    const withBody = buildCurlCommand(makeRequest(), true);
    expect(withBody).toContain('--data-raw');
    expect(withBody).toContain('book');

    const withBinary = buildCurlCommand(
      makeRequest({
        requestBody: {
          text: null,
          mimeType: 'application/octet-stream',
          sizeBytes: 100,
          isBinary: true,
          isTruncated: false,
        },
      }),
      true,
    );
    expect(withBinary).not.toContain('--data-raw');
  });
});
