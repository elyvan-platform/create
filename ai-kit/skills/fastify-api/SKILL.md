---
name: fastify-api
description: "Use when building or reviewing the Fastify API: adding routes or plugins, validating requests with Zod, readiness checks, error handling, logging, or testing endpoints with app.inject."
---

# Fastify API

Execution guide for the Fastify app. `AGENTS.md` keeps precedence.

## Structure

- `src/server.ts` — loads the environment, builds the app, listens, and closes on `SIGINT` /
  `SIGTERM`. Keep it thin.
- `src/app.ts` — `buildApp({ env, server })` creates the instance, decorates `app.env` (the
  validated environment) and registers **every module in `src/plugins/`** that exports `plugin`,
  in file name order — except that a plugin wrapped with `fastify-plugin` comes after the plugins
  its `dependencies` name. Tests build the app the same way.
- `src/plugins/health.ts` — `/health`, `/ready`, `/version`.
- `src/instrument.ts` — generated; imports every module in `src/instrument/`, which `dev` and
  `start` preload with `node --import` (e.g. Sentry, which must load before Fastify). Add a module
  there instead of editing the index.

## Adding a feature

1. Create `src/plugins/<feature>.ts` exporting `plugin: FastifyPluginAsync`. File names have a
   single dot (`orders.ts`); `*.test.ts` files are skipped by the loader.
2. Register routes inside the plugin; prefix them with `app.register(routes, { prefix })` when the
   feature owns a path segment.
3. Need a dependency that `/ready` should wait for (database, queue)? Push a check from the
   plugin: `app.readinessChecks.push({ name: "database", check: async () => { … } })`. A
   rejected check makes `/ready` answer 503 with the failing names.

## Validation and errors

- Validate params, query and body with Zod inside the handler (`schema.safeParse(request.body)`)
  and answer 400 with the issues; never trust unvalidated input.
- Throw or return explicit HTTP errors (`reply.code(404).send({ … })`). Never turn a failure into
  an empty success, and distinguish auth errors (401/403) from technical ones (5xx).
- Use `request.log` / `app.log` (pino) with structured fields; never log secrets or tokens.
- Every log line of a request carries `requestId`, and every response sends it back as
  `x-request-id`. A caller's `x-request-id` (e.g. from the api-client package or the web proxy) is
  kept when it is a plain token, so one id follows a request across apps. Quote it in error
  reports.

## Client IP and proxies

`request.ip` is the socket address unless `TRUST_PROXY_HOPS` says how many proxies stand in front
of the app (a load balancer, the platform's edge); then it is read from `X-Forwarded-For`. Set it
to the real number in production: too low and every client shares the proxy's IP (rate limits,
audit), too high and clients can choose their IP. Check the platform's documentation for its
number of hops.

## Rate limits (`rate-limit` block)

Every route except `/health`, `/ready` and `/version` is limited per client IP
(`RATE_LIMIT_MAX` per `RATE_LIMIT_WINDOW_SECONDS`); a refused request gets 429
`{ "error": "rate_limited" }` with `Retry-After`. Give expensive or abusable routes their own
limit, with a unique `name`:

```ts
import { limit } from "../rate-limit/limit.ts";

app.post("/exports", {
  preHandler: [app.authenticate, limit(app, {
    name: "exports", max: 5, windowSeconds: 3600,
    key: (request) => identityOf(request).userId,
  })],
}, handler);
```

With `auth`, sign-in, sign-up and password reset also allow 10 attempts per 15 minutes per account
and IP. Counters are in memory, per instance.

## Configuration

- New variables go in `src/env/` (see the `project-conventions` skill); read them from the
  parsed `Env`, not from `process.env`.
- `dev` runs `src/server.ts` with Node's type stripping and `--watch`; `build` compiles with
  `tsc -p tsconfig.build.json`; `start` runs `dist/server.js`. Both load `.env` when present.

## Testing

Build the app in the test and use `app.inject({ method, url, payload })`; close it afterwards.
Test status codes and JSON bodies, including the failure paths.
