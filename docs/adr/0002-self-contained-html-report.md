# Export Bug Reports as self-contained single-file HTML with full per-request headers

Each **Bug Report** is generated as a standalone `.html` file with inline CSS/JS and zero external CDN links, keeping every header on every **Selected Request** inside collapsed-by-default accordions. This guarantees zero data loss and offline shareability over Slack or email, at the cost of a slightly larger file size when many requests share headers.

## Considered Options

- **Deduplicate common headers into a shared section**: Reduces file size, but forces the reader to jump back and forth to verify the exact headers sent on a specific request.
- **Markdown or JSON export**: Smaller, but hard to scan visually when 20 requests each carry large header sets and nested payloads.
- **External CSS/JS via CDN**: Slightly smaller HTML file, but breaks offline or behind corporate proxies.
