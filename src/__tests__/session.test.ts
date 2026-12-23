import { describe, expect, it } from 'vitest';
import { MAX_CAPTURED_REQUESTS, appendWithCap } from '../session';
import type { CapturedRequest } from '../types';

function makeRequest(id: string): CapturedRequest {
  return {
    id,
    timestamp: '2026-12-23T10:00:00.000Z',
    method: 'GET',
    url: `https://api.example.com/${id}`,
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
}

describe('appendWithCap', () => {
  it('sets MAX_CAPTURED_REQUESTS to 500', () => {
    expect(MAX_CAPTURED_REQUESTS).toBe(500);
  });

  it('appends without evicting when under or at the cap', () => {
    const initial = [makeRequest('req-1')];
    const result = appendWithCap(initial, makeRequest('req-2'), new Set(), 5);
    expect(result.evictedCount).toBe(0);
    expect(result.requests.map((r) => r.id)).toEqual(['req-1', 'req-2']);
  });

  it('evicts the oldest unselected request when exceeding the cap', () => {
    const initial = [makeRequest('req-1'), makeRequest('req-2'), makeRequest('req-3')];
    const selected = new Set(['req-1']);

    const result = appendWithCap(initial, makeRequest('req-4'), selected, 3);

    expect(result.evictedCount).toBe(1);
    expect(result.requests.map((r) => r.id)).toEqual(['req-1', 'req-3', 'req-4']);
  });

  it('never evicts selected requests even when all existing requests are selected', () => {
    const initial = [makeRequest('req-1'), makeRequest('req-2')];
    const selected = new Set(['req-1', 'req-2']);

    const result = appendWithCap(initial, makeRequest('req-3'), selected, 2);

    expect(result.evictedCount).toBe(0);
    expect(result.requests.map((r) => r.id)).toEqual(['req-1', 'req-2', 'req-3']);
  });
});
