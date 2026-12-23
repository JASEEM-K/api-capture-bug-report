import { useEffect, useMemo, useRef, useState } from 'react';
import { captureFromHarEntry, formatBodyForDisplay, formatBytes, isFetchOrXhr } from './capture';
import { buildCurlCommand, redactHeaders } from './redaction';
import { downloadHtmlReport, generateBugReportHtml } from './report';
import type { CapturedRequest, PanelFilters } from './types';

function shortUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return rawUrl;
  }
}

function statusBadgeClass(status: number): string {
  if (status >= 200 && status < 300) return 'badge badge-2xx';
  if (status >= 300 && status < 400) return 'badge badge-3xx';
  if (status >= 400 && status < 500) return 'badge badge-4xx';
  if (status >= 500 || status === 0) return 'badge badge-5xx';
  return 'badge';
}

export function App() {
  const [capturing, setCapturing] = useState(false);
  const [requests, setRequests] = useState<CapturedRequest[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [filters, setFilters] = useState<PanelFilters>({
    search: '',
    fetchXhrOnly: true,
    hideOptions: true,
    errorsOnly: false,
  });

  const [exportOpen, setExportOpen] = useState(false);
  const [reportTitle, setReportTitle] = useState('API Bug Report');
  const [reportSummary, setReportSummary] = useState('');
  const [redactSecrets, setRedactSecrets] = useState(true);
  const [curlCopied, setCurlCopied] = useState(false);

  const capturingRef = useRef(capturing);
  capturingRef.current = capturing;

  useEffect(() => {
    const network = typeof chrome !== 'undefined' ? chrome.devtools?.network : undefined;
    if (!network) {
      return;
    }

    const handleRequestFinished = (entry: chrome.devtools.network.Request) => {
      if (!capturingRef.current) {
        return;
      }
      captureFromHarEntry(entry).then((captured) => {
        setRequests((prev) => [...prev, captured]);
      });
    };

    network.onRequestFinished.addListener(handleRequestFinished);
    return () => {
      network.onRequestFinished.removeListener(handleRequestFinished);
    };
  }, []);

  const visibleRequests = useMemo(() => {
    const query = filters.search.trim().toLowerCase();
    return requests.filter((req) => {
      if (filters.fetchXhrOnly && !isFetchOrXhr(req)) return false;
      if (filters.hideOptions && req.method.toUpperCase() === 'OPTIONS') return false;
      if (filters.errorsOnly && req.status > 0 && req.status < 400) return false;
      if (query) {
        const haystack = `${req.method} ${req.url} ${req.status} ${req.note}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [requests, filters]);

  const activeRequest = useMemo(
    () => requests.find((req) => req.id === activeId) ?? null,
    [requests, activeId],
  );

  const selectedRequests = useMemo(
    () => requests.filter((req) => selectedIds.has(req.id)),
    [requests, selectedIds],
  );

  const allVisibleSelected =
    visibleRequests.length > 0 && visibleRequests.every((req) => selectedIds.has(req.id));

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function toggleSelectAllVisible() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        visibleRequests.forEach((req) => next.delete(req.id));
      } else {
        visibleRequests.forEach((req) => next.add(req.id));
      }
      return next;
    });
  }

  function updateNote(id: string, note: string) {
    setRequests((prev) => prev.map((req) => (req.id === id ? { ...req, note } : req)));
  }

  function clearSession() {
    setRequests([]);
    setSelectedIds(new Set());
    setActiveId(null);
    setExportOpen(false);
  }

  function handleExport() {
    if (selectedRequests.length === 0) {
      return;
    }
    const html = generateBugReportHtml(selectedRequests, {
      title: reportTitle,
      summary: reportSummary,
      redactSecrets,
      exportedAt: new Date().toISOString(),
    });
    downloadHtmlReport(html, reportTitle);
    setExportOpen(false);
  }

  function handleCopyCurl(request: CapturedRequest) {
    const command = buildCurlCommand(request, redactSecrets);
    navigator.clipboard?.writeText(command).then(() => {
      setCurlCopied(true);
      setTimeout(() => setCurlCopied(false), 1200);
    });
  }

  const devToolsAvailable = typeof chrome !== 'undefined' && Boolean(chrome.devtools?.network);

  return (
    <div className="app">
      <header className="toolbar">
        <button
          type="button"
          className={capturing ? 'btn btn-recording' : 'btn btn-primary'}
          onClick={() => setCapturing((v) => !v)}
        >
          {capturing ? 'Capture ON' : 'Capture OFF'}
        </button>

        <button type="button" className="btn" onClick={clearSession} disabled={requests.length === 0}>
          Clear
        </button>

        <input
          type="search"
          className="search-input"
          placeholder="Filter URL, method, status, note..."
          value={filters.search}
          onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
        />

        <label className="toggle">
          <input
            type="checkbox"
            checked={filters.fetchXhrOnly}
            onChange={(e) => setFilters((f) => ({ ...f, fetchXhrOnly: e.target.checked }))}
          />
          Fetch/XHR only
        </label>

        <label className="toggle">
          <input
            type="checkbox"
            checked={filters.hideOptions}
            onChange={(e) => setFilters((f) => ({ ...f, hideOptions: e.target.checked }))}
          />
          Hide OPTIONS
        </label>

        <label className="toggle">
          <input
            type="checkbox"
            checked={filters.errorsOnly}
            onChange={(e) => setFilters((f) => ({ ...f, errorsOnly: e.target.checked }))}
          />
          4xx/5xx only
        </label>

        <button
          type="button"
          className="btn btn-export"
          disabled={selectedRequests.length === 0}
          onClick={() => setExportOpen((v) => !v)}
        >
          Export HTML ({selectedRequests.length})
        </button>
      </header>

      {exportOpen && (
        <section className="export-bar">
          <div className="export-fields">
            <input
              type="text"
              className="text-input"
              placeholder="Report title"
              value={reportTitle}
              onChange={(e) => setReportTitle(e.target.value)}
            />
            <textarea
              className="text-area"
              rows={2}
              placeholder="Optional summary for your backend developer..."
              value={reportSummary}
              onChange={(e) => setReportSummary(e.target.value)}
            />
          </div>
          <div className="export-actions">
            <label className="toggle">
              <input
                type="checkbox"
                checked={redactSecrets}
                onChange={(e) => setRedactSecrets(e.target.checked)}
              />
              Redact secrets (Authorization, Cookie, Set-Cookie)
            </label>
            <div className="export-buttons">
              <button type="button" className="btn" onClick={() => setExportOpen(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={handleExport}>
                Download .html ({selectedRequests.length} selected)
              </button>
            </div>
          </div>
        </section>
      )}

      {!devToolsAvailable && (
        <div className="notice">
          Chrome DevTools API is not available in this context. Load the built <code>dist/</code> folder as an unpacked extension and open the <strong>API Capture</strong> tab in DevTools.
        </div>
      )}

      <div className="workspace">
        <div className="table-pane">
          <table className="req-table">
            <thead>
              <tr>
                <th className="col-check">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAllVisible}
                    aria-label="Select all visible requests"
                  />
                </th>
                <th className="col-method">Method</th>
                <th className="col-status">Status</th>
                <th>URL</th>
                <th className="col-type">Type</th>
                <th className="col-time">Time</th>
              </tr>
            </thead>
            <tbody>
              {visibleRequests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty-cell">
                    {capturing
                      ? 'Waiting for matching network requests...'
                      : 'Toggle Capture ON to record requests in this session.'}
                  </td>
                </tr>
              ) : (
                visibleRequests.map((req) => {
                  const isActive = req.id === activeId;
                  const isSelected = selectedIds.has(req.id);
                  return (
                    <tr
                      key={req.id}
                      className={`${isActive ? 'row-active' : ''} ${isSelected ? 'row-selected' : ''}`}
                      onClick={() => setActiveId(req.id)}
                    >
                      <td className="col-check" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(req.id)}
                          aria-label={`Select ${req.method} ${req.url}`}
                        />
                      </td>
                      <td className="col-method mono">{req.method}</td>
                      <td className="col-status">
                        <span className={statusBadgeClass(req.status)}>
                          {req.status === 0 ? 'ERR' : req.status}
                        </span>
                      </td>
                      <td className="col-url mono" title={req.url}>
                        {req.note.trim() ? <span className="note-dot" title="Has note" /> : null}
                        {shortUrl(req.url)}
                      </td>
                      <td className="col-type muted">{req.resourceType}</td>
                      <td className="col-time muted">{req.durationMs} ms</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <aside className="detail-pane">
          {!activeRequest ? (
            <div className="empty-detail">Click a request row to inspect headers, payload, response, and add a note.</div>
          ) : (
            <div className="detail-content">
              <div className="detail-header">
                <div className="detail-title">
                  <span className="mono method-pill">{activeRequest.method}</span>
                  <span className={statusBadgeClass(activeRequest.status)}>
                    {activeRequest.status === 0 ? 'ERR' : `${activeRequest.status} ${activeRequest.statusText}`}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => handleCopyCurl(activeRequest)}
                  >
                    {curlCopied ? 'Copied cURL' : 'Copy as cURL'}
                  </button>
                </div>
                <div className="detail-url mono">{activeRequest.url}</div>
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
                  value={activeRequest.note}
                  onChange={(e) => updateNote(activeRequest.id, e.target.value)}
                />
              </div>

              {activeRequest.queryString.length > 0 && (
                <details className="section">
                  <summary>Query Parameters ({activeRequest.queryString.length})</summary>
                  <table className="kv-table">
                    <tbody>
                      {activeRequest.queryString.map((q, i) => (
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
                <summary>Request Headers ({activeRequest.requestHeaders.length})</summary>
                <table className="kv-table">
                  <tbody>
                    {redactHeaders(activeRequest.requestHeaders, redactSecrets).map((h, i) => (
                      <tr key={`${h.name}-${i}`}>
                        <td className="kv-key">{h.name}</td>
                        <td className="kv-val">{h.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>

              {activeRequest.requestBody && (
                <details className="section" open>
                  <summary>
                    Request Payload ({formatBytes(activeRequest.requestBody.sizeBytes)})
                  </summary>
                  <pre className="code-block">{formatBodyForDisplay(activeRequest.requestBody)}</pre>
                </details>
              )}

              <details className="section">
                <summary>Response Headers ({activeRequest.responseHeaders.length})</summary>
                <table className="kv-table">
                  <tbody>
                    {redactHeaders(activeRequest.responseHeaders, redactSecrets).map((h, i) => (
                      <tr key={`${h.name}-${i}`}>
                        <td className="kv-key">{h.name}</td>
                        <td className="kv-val">{h.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>

              <details className="section" open>
                <summary>
                  Response Body ({formatBytes(activeRequest.responseBody.sizeBytes)})
                </summary>
                <pre className="code-block">
                  {formatBodyForDisplay(activeRequest.responseBody) || '(empty body)'}
                </pre>
              </details>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
