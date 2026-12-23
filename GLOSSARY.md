# API Capture & Bug Report

A Chrome DevTools extension for frontend developers to collect selected HTTP requests and export a shareable HTML bug report for backend debugging.

## Language

**Capture Session**:
A recording window opened while capture is toggled on in the DevTools panel, holding the **Captured Requests** observed during testing.
_Avoid_: Test run, recording log

**Captured Request**:
A single HTTP call and its response observed during a **Capture Session**, containing its method, URL, status, timing, request headers, request payload, response headers, and response body.
_Avoid_: Endpoint hit, API call, log entry

**Selected Request**:
A **Captured Request** explicitly picked by the user to be included in a **Bug Report**, regardless of HTTP status code.
_Avoid_: Bookmarked call, error entry

**Bug Report**:
A standalone, single-file HTML snapshot generated from one or more **Selected Requests** to share with a backend developer.
_Avoid_: API documentation, export dump, spec

**Redaction**:
Masking sensitive HTTP headers (`Authorization`, `Cookie`, `Set-Cookie`, `Proxy-Authorization`, `X-Api-Key`, `Api-Key`, `X-Auth-Token`, `X-Csrf-Token`, and `X-Xsrf-Token`) when generating a **Bug Report**, unless the user opts to include raw values. Query parameters and request/response bodies are not automatically redacted.
_Avoid_: Sanitization, stripping

## Engineering Rules

**Test-First Rule**:
Write and commit test files covering all expected behaviors and edge cases before changing production code. Once test files are committed, do not modify them to make production code pass; change the production code to satisfy the tests.
