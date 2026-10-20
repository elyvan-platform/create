# ADR 0022 — Rate limits, request ids and trusted proxies

- **Status:** Proposed
- **Date:** 2026-10-20

## Context

Three production gaps in the Fastify template and blocks.

- **Rate limiting.** Better Auth limits only its own routes, and only in production. Nothing else
  is limited, so a script can hammer any route, and sign-in can be guessed at the per-IP pace.
- **The client IP.** Fastify was built without `trustProxy`. Behind a load balancer `request.ip`
  is then the proxy's address, so every client would share one rate-limit counter and one audit IP
  hash (ADR 0021). Trusting `X-Forwarded-For` blindly would let clients choose their IP instead.
- **Request ids.** The `api-client` package sends `x-request-id`, and the web proxy forwards it
  (ADR 0019), but the API generated its own ids (`req-1`, …). Nothing was returned to the
  client, so a client's error could not be matched with the API's logs.

## Decision

1. **Fastify template (`src/app.ts`).**
   - **Request ids.** `genReqId` keeps a caller's `x-request-id` when it matches
     `^[\w.:-]{1,128}$`; otherwise it generates a `randomUUID()`. Logs label it `requestId`, and
     an `onSend` hook returns it as `x-request-id` on every response.
   - **Trusted proxies.** `TRUST_PROXY_HOPS` is a new template variable (int, default 0). It sets
     how many proxies are trusted, through a hop-count `trustProxy` function: Fastify's types do
     not accept a number. With 0, `X-Forwarded-For` is ignored.
   - **Not set automatically.** The value is not written for Railway: its number of hops was not
     verified.
   - **Tests.** The `vitest` block's Fastify variant tests the request ids.
2. **`rate-limit` block** (Fastify, capability, `@fastify/rate-limit` 11.2.1).
   - **Counters.** It registers the library with `global: false` and uses its counters through
     `createRateLimit()`. The library's own global mode was rejected: its `onRoute` hook misses
     routes registered before it, such as `/api/auth/*` (the `auth` plugin loads first), and its
     429 body does not follow the API's `{ "error": code }` shape.
   - **`limit(app, { name, max, windowSeconds, key? })`** returns a hook that answers 429
     `{ "error": "rate_limited" }` with `Retry-After`. The `name` prefixes every key: all limits
     share one store, so without it two limits on the same IP would add up.
   - **Per-IP limit.** A root `onRequest` hook applies it to every route, including those
     registered earlier (checked: root hooks apply to routes of plugins registered before them).
     `/health`, `/ready` and `/version` are exempt, for platform probes. Defaults: 300 requests per
     60 s (`RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_SECONDS`).
   - **Per-account limit (`with/auth`).** It covers `POST /api/auth/sign-in/email`, `sign-up/email`
     and `request-password-reset`:
     - 10 attempts per 15 minutes, keyed by IP and normalised email, in `preHandler` because the
       key reads the body;
     - it slows down guessing one account without locking its owner out from another network.
   - **Storage.** Counters are in memory, per instance: with N instances a client gets up to N
     times the limit. A shared store (PostgreSQL, Redis) is a follow-up.

## Consequences

- **Validation** (2026-10-20).
  - **`rate-limit` integration tests (4).** They cover the 429 response with `Retry-After`, the
    exempt operational endpoints, `X-Forwarded-For` ignored with 0 hops and read with 1, and a
    route's own limit separate from the per-IP limit.
  - **Auth limit tests (2).** The 11th attempt is refused, the email's case is ignored, and
    another IP or another account is not affected.
  - **Request-id tests (2).**
  - **E2E.** `fastify-single`, `fastify-auth` (create with `rate-limit`), `add-to-single` and
    `add-auth-to-monorepo` (`add rate-limit`).
- **Existing projects.** They keep their `src/app.ts` and `src/env/fastify.ts`, because `add`
  does not rewrite files of units already applied. For them the block keeps working (review of
  PR #15):
  - `clientKey()` reads `X-Forwarded-For` itself when `TRUST_PROXY_HOPS` is set but Fastify
    still reports the socket address;
  - without the variable in the schema, the plugin warns at start that every client behind a
    proxy shares one limit.
- **IPv6.** Limiter keys keep @fastify/rate-limit's `normalizeIP()` (per /64, one spelling), so
  rotating IPv6 addresses inside a network gives no fresh allowance
  (GHSA-grpc-p53c-r64v; review of PR #15).
- **Tests.** Integration tests share one IP (`127.0.0.1`) per test process. They stay under the
  default per-IP limit; a project with heavier test files raises `RATE_LIMIT_MAX` in its test
  environment.
