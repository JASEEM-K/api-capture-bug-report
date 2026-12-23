import { formatBodyForDisplay, formatBytes } from './capture';
import { buildCurlCommand, redactHeaders } from './redaction';
import type { CapturedRequest, HeaderEntry, ReportMetadata } from './types';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function statusClass(status: number): string {
  if (status >= 200 && status < 300) return 'status-2xx';
  if (status >= 300 && status < 400) return 'status-3xx';
  if (status >= 400 && status < 500) return 'status-4xx';
  if (status >= 500) return 'status-5xx';
  return 'status-0';
}

function renderHeadersTable(headers: HeaderEntry[]): string {
  if (headers.length === 0) {
    return '<p class="empty">No headers</p>';
  }
  const rows = headers
    .map(
      (h) => `
      <tr>
        <td class="kv-key">${escapeHtml(h.name)}</td>
        <td class="kv-val">${escapeHtml(h.value)}</td>
      </tr>`,
    )
    .join('');
  return `<table class="kv-table"><tbody>${rows}</tbody></table>`;
}

function formatHeadersText(headers: HeaderEntry[]): string {
  return headers.map((h) => `${h.name}: ${h.value}`).join('\n');
}

function renderAccordion(
  label: string,
  meta: string,
  copyText: string,
  contentHtml: string,
): string {
  return `
    <details class="accordion">
      <summary>
        <span class="acc-title">${escapeHtml(label)}</span>
        <span class="acc-meta">${escapeHtml(meta)}</span>
        <button type="button" class="copy-btn" data-copy="${escapeHtml(copyText)}">Copy</button>
      </summary>
      <div class="accordion-body">${contentHtml}</div>
    </details>`;
}

function renderRequestCard(request: CapturedRequest, index: number, redactSecrets: boolean): string {
  const reqHeaders = redactHeaders(request.requestHeaders, redactSecrets);
  const resHeaders = redactHeaders(request.responseHeaders, redactSecrets);
  const curl = buildCurlCommand(request, redactSecrets);

  const reqBodyDisplay = request.requestBody ? formatBodyForDisplay(request.requestBody) : '';
  const resBodyDisplay = formatBodyForDisplay(request.responseBody);

  const queryAccordion =
    request.queryString.length > 0
      ? renderAccordion(
          'Query Parameters',
          `${request.queryString.length} params`,
          request.queryString.map((q) => `${q.name}=${q.value}`).join('\n'),
          `<table class="kv-table"><tbody>${request.queryString
            .map(
              (q) =>
                `<tr><td class="kv-key">${escapeHtml(q.name)}</td><td class="kv-val">${escapeHtml(q.value)}</td></tr>`,
            )
            .join('')}</tbody></table>`,
        )
      : '';

  const reqHeadersAccordion = renderAccordion(
    'Request Headers',
    `${reqHeaders.length} headers`,
    formatHeadersText(reqHeaders),
    renderHeadersTable(reqHeaders),
  );

  const reqPayloadAccordion = request.requestBody
    ? renderAccordion(
        'Request Payload',
        `${request.requestBody.mimeType || 'raw'} · ${formatBytes(request.requestBody.sizeBytes)}`,
        reqBodyDisplay,
        `<pre class="code-block">${escapeHtml(reqBodyDisplay)}</pre>`,
      )
    : '';

  const resHeadersAccordion = renderAccordion(
    'Response Headers',
    `${resHeaders.length} headers`,
    formatHeadersText(resHeaders),
    renderHeadersTable(resHeaders),
  );

  const resBodyContent = resBodyDisplay
    ? `<pre class="code-block">${escapeHtml(resBodyDisplay)}</pre>`
    : '<p class="empty">Empty response body</p>';

  const resBodyAccordion = renderAccordion(
    'Response Body',
    `${request.responseBody.mimeType || 'raw'} · ${formatBytes(request.responseBody.sizeBytes)}`,
    resBodyDisplay,
    resBodyContent,
  );

  const noteHtml = request.note.trim()
    ? `<div class="req-note"><strong>Note:</strong> ${escapeHtml(request.note.trim())}</div>`
    : '';

  const statusLabel = request.status === 0 ? 'ERR' : `${request.status}${request.statusText ? ` ${request.statusText}` : ''}`;

  return `
    <article class="request-card" data-search="${escapeHtml(`${request.method} ${request.url} ${request.status} ${request.note}`.toLowerCase())}">
      <header class="card-header">
        <div class="card-title-row">
          <span class="req-index">#${index + 1}</span>
          <span class="method-badge">${escapeHtml(request.method)}</span>
          <span class="status-badge ${statusClass(request.status)}">${escapeHtml(statusLabel)}</span>
          <code class="req-url">${escapeHtml(request.url)}</code>
        </div>
        <div class="card-meta-row">
          <span>${escapeHtml(new Date(request.timestamp).toLocaleString())}</span>
          <span>${request.durationMs} ms</span>
          <span class="res-type">${escapeHtml(request.resourceType)}</span>
          <button type="button" class="curl-btn" data-copy="${escapeHtml(curl)}">Copy as cURL</button>
        </div>
      </header>
      ${noteHtml}
      <div class="accordions">
        ${queryAccordion}
        ${reqHeadersAccordion}
        ${reqPayloadAccordion}
        ${resHeadersAccordion}
        ${resBodyAccordion}
      </div>
    </article>`;
}

export function generateBugReportHtml(requests: CapturedRequest[], metadata: ReportMetadata): string {
  const title = metadata.title.trim() || 'API Bug Report';
  const summaryHtml = metadata.summary.trim()
    ? `<p class="report-summary">${escapeHtml(metadata.summary.trim())}</p>`
    : '';

  const cardsHtml = requests
    .map((req, idx) => renderRequestCard(req, idx, metadata.redactSecrets))
    .join('\n');

  const redactionLabel = metadata.redactSecrets
    ? 'Secrets redacted (Authorization, Cookie, Set-Cookie)'
    : 'Raw headers included (unredacted)';

  const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect x="6" y="6" width="116" height="116" rx="26" fill="#2563EB"/><path d="M44 36 C34 36 32 42 32 50 L32 56 C32 61 28 64 24 64 C28 64 32 67 32 72 L32 78 C32 86 34 92 44 92" fill="none" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><path d="M84 36 C94 36 96 42 96 50 L96 56 C96 61 100 64 104 64 C100 64 96 67 96 72 L96 78 C96 86 94 92 84 92" fill="none" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><circle cx="64" cy="64" r="14" fill="#EF4444"/><circle cx="64" cy="64" r="14" fill="none" stroke="#FFFFFF" stroke-width="5"/></svg>`;
  const faviconDataUri = `data:image/svg+xml,${encodeURIComponent(faviconSvg)}`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="icon" type="image/svg+xml" href="${faviconDataUri}" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #f6f7f9;
      --surface: #ffffff;
      --surface-alt: #f0f2f5;
      --border: #d8dde6;
      --text: #1b2230;
      --muted: #5c667a;
      --accent: #2563eb;
      --code-bg: #f3f5f8;
      --note-bg: #fff8e6;
      --note-border: #e5c158;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #0f131a;
        --surface: #171c26;
        --surface-alt: #1f2633;
        --border: #2c3547;
        --text: #e6ebf5;
        --muted: #98a4ba;
        --accent: #60a5fa;
        --code-bg: #11161f;
        --note-bg: #2a2414;
        --note-border: #7a6220;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.45;
    }
    .container { max-width: 1120px; margin: 0 auto; }
    .report-header {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 20px 24px;
      margin-bottom: 16px;
    }
    .report-header h1 { margin: 0 0 8px; font-size: 22px; }
    .report-summary { margin: 8px 0 12px; color: var(--text); white-space: pre-wrap; }
    .meta-bar { display: flex; flex-wrap: wrap; gap: 12px; font-size: 13px; color: var(--muted); }
    .meta-pill {
      background: var(--surface-alt);
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 2px 10px;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      margin-bottom: 16px;
    }
    .search-input {
      flex: 1 1 260px;
      padding: 8px 12px;
      border-radius: 6px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      font-size: 13px;
    }
    button {
      cursor: pointer;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      border-radius: 6px;
      padding: 6px 10px;
      font-size: 12px;
      font-weight: 500;
    }
    button:hover { border-color: var(--accent); color: var(--accent); }
    .request-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      margin-bottom: 14px;
      overflow: hidden;
    }
    .card-header { padding: 14px 16px; border-bottom: 1px solid var(--border); }
    .card-title-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .req-index { color: var(--muted); font-size: 12px; font-weight: 600; }
    .method-badge, .status-badge {
      font-size: 11px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 4px;
      letter-spacing: 0.02em;
    }
    .method-badge { background: var(--surface-alt); border: 1px solid var(--border); }
    .status-2xx { background: #dcfce7; color: #166534; }
    .status-3xx { background: #dbeafe; color: #1e40af; }
    .status-4xx { background: #fef3c7; color: #92400e; }
    .status-5xx, .status-0 { background: #fee2e2; color: #991b1b; }
    .req-url {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 13px;
      word-break: break-all;
    }
    .card-meta-row {
      margin-top: 8px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 14px;
      font-size: 12px;
      color: var(--muted);
    }
    .curl-btn { margin-left: auto; }
    .req-note {
      background: var(--note-bg);
      border-bottom: 1px solid var(--note-border);
      padding: 10px 16px;
      font-size: 13px;
      white-space: pre-wrap;
    }
    .accordions { display: flex; flex-direction: column; }
    .accordion { border-bottom: 1px solid var(--border); }
    .accordion:last-child { border-bottom: none; }
    .accordion summary {
      list-style: none;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 16px;
      cursor: pointer;
      background: var(--surface-alt);
      font-size: 13px;
      user-select: none;
    }
    .accordion summary::-webkit-details-marker { display: none; }
    .accordion summary::before { content: "▸"; font-size: 11px; color: var(--muted); width: 12px; }
    .accordion[open] summary::before { content: "▾"; }
    .acc-title { font-weight: 600; }
    .acc-meta { color: var(--muted); font-size: 12px; }
    .copy-btn { margin-left: auto; padding: 3px 8px; font-size: 11px; }
    .accordion-body { padding: 12px 16px; background: var(--surface); }
    .kv-table { width: 100%; border-collapse: collapse; font-size: 12px; }
    .kv-table tr { border-bottom: 1px solid var(--border); }
    .kv-table tr:last-child { border-bottom: none; }
    .kv-key {
      width: 240px;
      padding: 5px 10px 5px 0;
      vertical-align: top;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-weight: 600;
      color: var(--muted);
      word-break: break-word;
    }
    .kv-val {
      padding: 5px 0;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      word-break: break-all;
      white-space: pre-wrap;
    }
    .code-block {
      margin: 0;
      padding: 12px;
      border-radius: 6px;
      border: 1px solid var(--border);
      background: var(--code-bg);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .empty { margin: 0; color: var(--muted); font-size: 12px; font-style: italic; }
  </style>
</head>
<body>
  <div class="container">
    <section class="report-header">
      <h1>${escapeHtml(title)}</h1>
      ${summaryHtml}
      <div class="meta-bar">
        <span class="meta-pill">${requests.length} selected request${requests.length === 1 ? '' : 's'}</span>
        <span class="meta-pill">Exported ${escapeHtml(new Date(metadata.exportedAt).toLocaleString())}</span>
        <span class="meta-pill">${escapeHtml(redactionLabel)}</span>
      </div>
    </section>

    <div class="toolbar">
      <input id="search" class="search-input" type="search" placeholder="Filter requests by method, URL, status, or note..." />
      <button type="button" id="expand-all">Expand All</button>
      <button type="button" id="collapse-all">Collapse All</button>
    </div>

    <main id="requests">
      ${cardsHtml}
    </main>
  </div>

  <script>
    (function () {
      const searchInput = document.getElementById('search');
      const cards = Array.from(document.querySelectorAll('.request-card'));
      const accordions = Array.from(document.querySelectorAll('details.accordion'));

      if (searchInput) {
        searchInput.addEventListener('input', function () {
          const query = searchInput.value.trim().toLowerCase();
          cards.forEach(function (card) {
            const haystack = card.getAttribute('data-search') || '';
            card.style.display = !query || haystack.includes(query) ? '' : 'none';
          });
        });
      }

      document.getElementById('expand-all')?.addEventListener('click', function () {
        accordions.forEach(function (d) { d.open = true; });
      });

      document.getElementById('collapse-all')?.addEventListener('click', function () {
        accordions.forEach(function (d) { d.open = false; });
      });

      document.addEventListener('click', function (event) {
        const target = event.target;
        if (!(target instanceof HTMLButtonElement)) return;
        const text = target.getAttribute('data-copy');
        if (text === null) return;
        event.preventDefault();
        event.stopPropagation();

        const original = target.textContent;
        const done = function () {
          target.textContent = 'Copied';
          setTimeout(function () { target.textContent = original; }, 1200);
        };

        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(function () {});
        } else {
          const area = document.createElement('textarea');
          area.value = text;
          document.body.appendChild(area);
          area.select();
          try { document.execCommand('copy'); done(); } catch (e) {}
          document.body.removeChild(area);
        }
      });
    })();
  </script>
</body>
</html>`;
}

export function downloadHtmlReport(html: string, title: string): void {
  const slug = (title.trim() || 'api-bug-report')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `${slug || 'api-bug-report'}-${timestamp}.html`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
