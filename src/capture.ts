import type { CapturedBody, CapturedRequest, HeaderEntry, QueryParamEntry } from './types';

export const MAX_TEXT_BODY_BYTES = 1024 * 1024; // 1 MB

const TEXT_MIME_PATTERNS = [
  'text/',
  'application/json',
  '+json',
  'application/xml',
  '+xml',
  'application/javascript',
  'application/x-www-form-urlencoded',
  'application/graphql',
];

const BINARY_MIME_PREFIXES = ['image/', 'audio/', 'video/', 'font/'];
const BINARY_MIME_EXACT = [
  'application/octet-stream',
  'application/pdf',
  'application/zip',
  'application/gzip',
  'application/wasm',
];

let sequence = 0;

function nextId(): string {
  sequence += 1;
  return `req-${Date.now()}-${sequence}`;
}

export function isBinaryMimeType(mimeType: string): boolean {
  const normalized = mimeType.toLowerCase().split(';')[0].trim();
  if (!normalized) {
    return false;
  }
  if (TEXT_MIME_PATTERNS.some((pattern) => normalized.includes(pattern))) {
    return false;
  }
  if (BINARY_MIME_PREFIXES.some((prefix) => normalized.startsWith(prefix))) {
    return true;
  }
  return BINARY_MIME_EXACT.includes(normalized);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function truncateText(text: string): { value: string; isTruncated: boolean } {
  const encoder = new TextEncoder();
  const encoded = encoder.encode(text);
  if (encoded.byteLength <= MAX_TEXT_BODY_BYTES) {
    return { value: text, isTruncated: false };
  }
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const sliced = decoder.decode(encoded.slice(0, MAX_TEXT_BODY_BYTES));
  return {
    value: `${sliced}\n\n[Truncated: body exceeded 1 MB (${formatBytes(encoded.byteLength)} total)]`,
    isTruncated: true,
  };
}

function extractRequestBody(harRequest: chrome.devtools.network.Request['request']): CapturedBody | null {
  const postData = harRequest.postData;
  if (!postData) {
    return null;
  }

  const mimeType = postData.mimeType || '';
  if (postData.text !== undefined && postData.text !== '') {
    if (isBinaryMimeType(mimeType)) {
      return {
        text: null,
        mimeType,
        sizeBytes: postData.text.length,
        isBinary: true,
        isTruncated: false,
      };
    }
    const rawBytes = new TextEncoder().encode(postData.text).byteLength;
    const { value, isTruncated } = truncateText(postData.text);
    return {
      text: value,
      mimeType,
      sizeBytes: rawBytes,
      isBinary: false,
      isTruncated,
    };
  }

  if (postData.params && postData.params.length > 0) {
    const serialized = JSON.stringify(
      postData.params.map((p) => ({
        name: p.name,
        value: p.value ?? (p.fileName ? `[File: ${p.fileName}]` : ''),
        contentType: p.contentType,
      })),
      null,
      2,
    );
    const rawBytes = new TextEncoder().encode(serialized).byteLength;
    const { value, isTruncated } = truncateText(serialized);
    return {
      text: value,
      mimeType: mimeType || 'multipart/form-data',
      sizeBytes: rawBytes,
      isBinary: false,
      isTruncated,
    };
  }

  return null;
}

function buildResponseBody(
  content: string,
  encoding: string,
  mimeType: string,
  fallbackSize: number,
): CapturedBody {
  const isBase64 = encoding === 'base64';
  const binaryByMime = isBinaryMimeType(mimeType);
  const estimatedSize = fallbackSize >= 0 ? fallbackSize : content.length;

  if (binaryByMime || isBase64) {
    return {
      text: null,
      mimeType: mimeType || 'application/octet-stream',
      sizeBytes: isBase64 ? Math.floor((content.length * 3) / 4) : estimatedSize,
      isBinary: true,
      isTruncated: false,
    };
  }

  if (!content) {
    return {
      text: '',
      mimeType,
      sizeBytes: 0,
      isBinary: false,
      isTruncated: false,
    };
  }

  const rawBytes = new TextEncoder().encode(content).byteLength;
  const { value, isTruncated } = truncateText(content);
  return {
    text: value,
    mimeType,
    sizeBytes: rawBytes,
    isBinary: false,
    isTruncated,
  };
}

export function formatBodyForDisplay(body: CapturedBody): string {
  if (body.isBinary) {
    return `[Binary content: ${body.mimeType || 'unknown'}, ${formatBytes(body.sizeBytes)}]`;
  }
  if (!body.text) {
    return '';
  }

  const mime = body.mimeType.toLowerCase();
  if (!body.isTruncated && (mime.includes('json') || body.text.trimStart().startsWith('{') || body.text.trimStart().startsWith('['))) {
    try {
      return JSON.stringify(JSON.parse(body.text), null, 2);
    } catch {
      return body.text;
    }
  }

  if (!body.isTruncated && mime.includes('application/x-www-form-urlencoded')) {
    try {
      const params = new URLSearchParams(body.text);
      const entries = Array.from(params.entries());
      if (entries.length > 0) {
        return entries.map(([key, val]) => `${key}: ${val}`).join('\n');
      }
    } catch {
      return body.text;
    }
  }

  return body.text;
}

export function captureFromHarEntry(entry: chrome.devtools.network.Request): Promise<CapturedRequest> {
  const harRequest = entry.request;
  const harResponse = entry.response;
  const resourceType = ((entry as unknown as { _resourceType?: string })._resourceType ?? 'other').toLowerCase();

  const requestHeaders: HeaderEntry[] = harRequest.headers.map((h) => ({ name: h.name, value: h.value }));
  const responseHeaders: HeaderEntry[] = harResponse.headers.map((h) => ({ name: h.name, value: h.value }));
  const queryString: QueryParamEntry[] = harRequest.queryString.map((q) => ({ name: q.name, value: q.value }));

  const mimeType = harResponse.content?.mimeType || '';
  const fallbackSize = harResponse.content?.size ?? -1;

  return new Promise((resolve) => {
    entry.getContent((content, encoding) => {
      const responseBody = buildResponseBody(content ?? '', encoding ?? '', mimeType, fallbackSize);
      resolve({
        id: nextId(),
        timestamp: entry.startedDateTime || new Date().toISOString(),
        method: harRequest.method,
        url: harRequest.url,
        status: harResponse.status,
        statusText: harResponse.statusText || '',
        resourceType,
        durationMs: Math.max(0, Math.round(entry.time || 0)),
        requestHeaders,
        queryString,
        requestBody: extractRequestBody(harRequest),
        responseHeaders,
        responseBody,
        note: '',
      });
    });
  });
}

export function isFetchOrXhr(request: CapturedRequest): boolean {
  return request.resourceType === 'fetch' || request.resourceType === 'xhr';
}
