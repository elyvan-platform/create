# ADR 0031 — Internal packages with any name, and the `worker` app template

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

Packages could only come from four blocks, so every other shared package was written by hand. A
service without a public API (jobs, schedules) was also requested. The service blocks are Fastify
plugins and tests, and every service must expose `/health`, `/ready` and `/version`.

## Decision

1. **Generic `package` block** (monorepo only). `elyvan add package <name>` creates an empty
   TypeScript-source package. `elyvan.json` records `{ name, block: "package", path }`, with no
   schema change. Names are kebab-case, unique, and neither an app name nor the id of a package
   block; other block ids (`email`) are allowed. Consumers add the dependency by hand.
2. **Template `extends`**, for app templates, one level. The child inherits every contribution and
   file of its parent and may declare only its identity, default app name and skills. Blocks list
   the child in `supports.templates` explicitly; a block applied to the child uses
   `variants/<child>/` if present, otherwise `variants/<parent>/` (`perTemplate` likewise).
3. **`worker` template**, extending `fastify`: the same operational contract, Dockerfile and deploy
   entries, with no routes besides the operational ones.
4. **Blocks on a worker:** `env`, `database`, `jobs`, `openrouter`, `email`, `storage`, `sentry`,
   `vitest`, `docker`, `docker-context`, `railway`, `ci`. Blocks with public routes (auth family,
   `mcp`, `rate-limit`, `telegram`, `github`) stay Fastify-only.
5. A worker runs its own jobs and schedules. Handing jobs from an API to a worker is not generated.

This extends the app template list of ADR 0001 (decision 2); the frameworks do not change.

## Alternatives rejected

- A worker without Fastify: it needs a second plugin, readiness and test contract for the blocks.
- Copying the Fastify template and block variants: two sources that drift (LES-007).
- Inheriting `supports`: webhooks and auth would silently reach workers.
- A `worker` capability on Fastify: the app type would not show in the manifest or the template list.
- New fields in `elyvan.json` for named packages, or a `create --package` flag: not needed.

## Consequences

- Older CLIs reject a manifest with a generic package as an unknown block.
- A worker and an API in one monorepo both default to port 3000 in `pnpm dev`; set `PORT` in the
  worker's `.env`.
- In `docker-compose.prod.yml` the worker publishes a host port like any service.
- Development compose shares one database between apps.
