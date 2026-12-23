# API Capture & Bug Report

A Manifest V3 Chrome DevTools extension for frontend developers to capture HTTP requests, annotate specific failures, and export a self-contained HTML bug report for backend debugging.

## Features

- **Wire-level capture**: Records requests directly through `chrome.devtools.network.onRequestFinished` with no page injection, no CSP conflicts, and no `chrome.debugger` warning banner.
- **Smart session cap**: Retains up to 500 captured requests per session, evicting the oldest unselected entries first so selected requests are never dropped.
- **Noise filtering**: Filter by Fetch/XHR only, hide `OPTIONS` preflights, show `4xx`/`5xx` errors only, or search by method, URL, status, and note.
- **Context & cURL export**: Inspect headers, query parameters, formatted JSON/form payloads, add per-request notes, and copy any request as a shell-escaped `cURL` command.
- **Redacted single-file HTML report**: Exports one offline-friendly `.html` snapshot with inline CSS/JS, search, expand/collapse controls, copy buttons, light/dark mode, and automatic HTML escaping.

## Architecture

```mermaid
flowchart LR
  DevTools["chrome.devtools.network"] --> Hook["useCaptureSession"]
  Hook --> Capture["capture.ts (normalize & truncate)"]
  Hook --> Session["session.ts (500-entry eviction)"]
  Hook --> App["App.tsx + ErrorBoundary"]
  App --> Table["RequestTable"]
  App --> Detail["RequestDetail"]
  App --> Export["ExportPanel"]
  Export --> Redaction["redaction.ts"]
  Export --> Report["report.ts (self-contained HTML)"]
```

- [Domain Glossary](GLOSSARY.md)
- [Engineering & Test-First Rules](AGENTS.md)
- [ADR 0001: DevTools panel capture](docs/adr/0001-devtools-panel-capture.md)
- [ADR 0002: Self-contained HTML report](docs/adr/0002-self-contained-html-report.md)

## Development

```bash
npm install
npm run typecheck
npm run lint
npm test
npm run build
```

### Packaging for Distribution

```bash
npm run package
```

This builds `dist/` and creates `release/api-capture-bug-report-v1.0.0.zip` for Chrome Web Store upload or manual sharing.

## Load Unpacked in Chrome

1. Run `npm run build` (or extract the release `.zip`).
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select `dist/`.
4. Open DevTools on any page and switch to the **API Capture** tab.
5. Toggle **Capture ON** to start recording.

## Redaction Scope & Limitations

- When **Redact secrets** is enabled (default), these headers are replaced with `[REDACTED]` (case-insensitive) in the preview, cURL copy, and exported HTML report:
  - `Authorization`
  - `Cookie`
  - `Set-Cookie`
  - `Proxy-Authorization`
  - `X-Api-Key`
  - `Api-Key`
  - `X-Auth-Token`
  - `X-Csrf-Token`
  - `X-Xsrf-Token`
- Query parameters and request/response bodies are **not** automatically redacted. Review reports before sharing if an endpoint transmits credentials in the URL or payload.
- Text bodies exceeding 1 MB are truncated with a notice. Binary and base64-encoded bodies are recorded by MIME type and size only.
- Capture requires DevTools to be open while recording (see [ADR 0001](docs/adr/0001-devtools-panel-capture.md)).

## Branch Strategy

- `main`: Release-ready, tested code (`v1.0.0`).
- `beta`: Active development branch for upcoming features.

## License

MIT — Copyright (c) 2026 Jaseem. See [LICENSE](LICENSE).
