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

## Configuration

- New variables go in `src/env/` (see the `project-conventions` skill); read them from the
  parsed `Env`, not from `process.env`.
- `dev` runs `src/server.ts` with Node's type stripping and `--watch`; `build` compiles with
  `tsc -p tsconfig.build.json`; `start` runs `dist/server.js`. Both load `.env` when present.

## Testing

Build the app in the test and use `app.inject({ method, url, payload })`; close it afterwards.
Test status codes and JSON bodies, including the failure paths.
