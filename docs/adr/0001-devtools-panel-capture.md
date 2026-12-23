# Use a Chrome DevTools Panel for network capture

We built the extension as a Chrome DevTools panel using `chrome.devtools.network.onRequestFinished` instead of injecting a `fetch`/`XHR` patch into the page or using `chrome.debugger`. This gives exact wire-level request/response headers, payloads, and bodies with zero CSP conflicts and no browser debugging warning banner, at the cost of requiring DevTools to be open while recording.

## Considered Options

- **Injected `fetch`/`XHR` monkey-patch + Popup/Side Panel**: Works without DevTools open, but cannot read browser-managed headers (`Cookie`, `Origin`, `Referer`, `Set-Cookie`), can break under strict CSP, and misses redirects.
- **`chrome.debugger` API**: Captures full network data without DevTools open, but displays Chrome's persistent "started debugging this browser" warning bar.
