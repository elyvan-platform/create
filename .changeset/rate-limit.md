---
"@elyvan-platform/cli": minor
---

Fastify APIs get request ids and a correct client IP behind proxies, and a new `rate-limit`
block.

- **Request ids.** A caller's `x-request-id` is kept when it is a plain token; otherwise a UUID is
  generated. The id is logged as `requestId` and returned on every response.
- **Trusted proxies.** `TRUST_PROXY_HOPS` (default 0) sets how many proxies are trusted to report
  the client IP in `X-Forwarded-For`. Set it in production behind a load balancer.
- **The `rate-limit` block.**
  - Every route except `/health`, `/ready` and `/version` is limited per client IP
    (`RATE_LIMIT_MAX` per `RATE_LIMIT_WINDOW_SECONDS`).
  - A refused request gets 429 `{ "error": "rate_limited" }` with `Retry-After`.
  - `limit()` adds stricter limits to individual routes.
  - With `auth`, sign-in, sign-up and password reset allow 10 attempts per 15 minutes per account
    and IP.
