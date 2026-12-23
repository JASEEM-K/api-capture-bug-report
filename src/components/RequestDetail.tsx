import { useState } from 'react';
import { formatBodyForDisplay, formatBytes } from '../capture';
import { buildCurlCommand, redactHeaders } from '../redaction';
import type { CapturedRequest } from '../types';
import { copyTextToClipboard } from '../utils/clipboard';

function statusBadgeClass(status: number): string {
  if (status >= 200 && status < 300) return 'badge badge-2xx';
  if (status >= 300 && status < 400) return 'badge badge-3xx';
  if (status >= 400 && status < 500) return 'badge badge-4xx';
  if (status >= 500 || status === 0) return 'badge badge-5xx';
  return 'badge';
}

interface RequestDetailProps {
  request: CapturedRequest | null;
  redactSecrets: boolean;
  onNoteChange: (id: string, note: string) => void;
}

export function RequestDetail({ request, redactSecrets, onNoteChange }: RequestDetailProps) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');

  if (!request) {
    return (
      <aside className="detail-pane">
        <div className="empty-detail">
          Click a request row to inspect headers, payload, response, and add a note.
        </div>
      </aside>
    );
  }

  async function handleCopyCurl(target: CapturedRequest) {
    const command = buildCurlCommand(target, redactSecrets);
    const ok = await copyTextToClipboard(command);
    setCopyStatus(ok ? 'copied' : 'failed');
    setTimeout(() => setCopyStatus('idle'), 1200);
  }

  const copyLabel =
    copyStatus === 'copied'
      ? 'Copied cURL'
      : copyStatus === 'failed'
        ? 'Copy failed'
        : 'Copy as cURL';

  return (
    <aside className="detail-pane">
      <div className="detail-content">
        <div className="detail-header">
          <div className="detail-title">
            <span className="mono method-pill">{request.method}</span>
            <span className={statusBadgeClass(request.status)}>
              {request.status === 0 ? 'ERR' : `${request.status} ${request.statusText}`}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void handleCopyCurl(request)}
            >
              {copyLabel}
            </button>
          </div>
          <div className="detail-url mono">{request.url}</div>
        </div>

        <div className="note-box">
          <label htmlFor="request-note" className="note-label">
            Note for Bug Report
          </label>
          <textarea
            id="request-note"
            className="text-area"
            rows={2}
            placeholder="Optional context (e.g., expected number for totalPrice, got string)..."
            value={request.note}
            onChange={(e) => onNoteChange(request.id, e.target.value)}
          />
        </div>

        {request.queryString.length > 0 && (
          <details className="section">
            <summary>Query Parameters ({request.queryString.length})</summary>
            <table className="kv-table">
              <tbody>
                {request.queryString.map((q, i) => (
                  <tr key={`${q.name}-${i}`}>
                    <td className="kv-key">{q.name}</td>
                    <td className="kv-val">{q.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}

        <details className="section">
          <summary>Request Headers ({request.requestHeaders.length})</summary>
          <table className="kv-table">
            <tbody>
              {redactHeaders(request.requestHeaders, redactSecrets).map((h, i) => (
                <tr key={`${h.name}-${i}`}>
                  <td className="kv-key">{h.name}</td>
                  <td className="kv-val">{h.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>

        {request.requestBody && (
          <details className="section" open>
            <summary>Request Payload ({formatBytes(request.requestBody.sizeBytes)})</summary>
            <pre className="code-block">{formatBodyForDisplay(request.requestBody)}</pre>
          </details>
        )}

        <details className="section">
          <summary>Response Headers ({request.responseHeaders.length})</summary>
          <table className="kv-table">
            <tbody>
              {redactHeaders(request.responseHeaders, redactSecrets).map((h, i) => (
                <tr key={`${h.name}-${i}`}>
                  <td className="kv-key">{h.name}</td>
                  <td className="kv-val">{h.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>

        <details className="section" open>
          <summary>Response Body ({formatBytes(request.responseBody.sizeBytes)})</summary>
          <pre className="code-block">
            {formatBodyForDisplay(request.responseBody) || '(empty body)'}
          </pre>
        </details>
      </div>
    </aside>
  );
}
