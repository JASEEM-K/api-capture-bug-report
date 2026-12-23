import type { CapturedRequest, HeaderEntry } from './types';

const SENSITIVE_HEADERS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'proxy-authorization',
  'x-api-key',
  'api-key',
  'x-auth-token',
  'x-csrf-token',
  'x-xsrf-token',
]);

export function redactHeaders(headers: HeaderEntry[], redactSecrets: boolean): HeaderEntry[] {
  if (!redactSecrets) {
    return headers;
  }
  return headers.map((header) => {
    if (SENSITIVE_HEADERS.has(header.name.toLowerCase())) {
      return { name: header.name, value: '[REDACTED]' };
    }
    return header;
  });
}

function shellEscape(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export function buildCurlCommand(request: CapturedRequest, redactSecrets: boolean): string {
  const parts: string[] = ['curl'];

  if (request.method && request.method.toUpperCase() !== 'GET') {
    parts.push('-X', request.method.toUpperCase());
  }

  parts.push(shellEscape(request.url));

  const headers = redactHeaders(request.requestHeaders, redactSecrets);
  for (const header of headers) {
    // Skip HTTP/2 pseudo-headers such as :method, :path, :authority
    if (header.name.startsWith(':')) {
      continue;
    }
    const lower = header.name.toLowerCase();
    if (lower === 'content-length' || lower === 'host') {
      continue;
    }
    parts.push('-H', shellEscape(`${header.name}: ${header.value}`));
  }

  if (request.requestBody && !request.requestBody.isBinary && request.requestBody.text) {
    parts.push('--data-raw', shellEscape(request.requestBody.text));
  }

  return parts.join(' \\\n  ');
}
