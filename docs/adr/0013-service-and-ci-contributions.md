# ADR 0013 — Service, CI and build-script contributions

- **Status:** Proposed
- **Date:** 2026-10-19

## Context

ADR 0002 reserved `compose` and `ci` in `block.json` for Phase 3. The first capabilities (`ci`,
`database`) need them, and also revealed two more needs (2026-10-19):

- pnpm 12 fails `pnpm install` when a dependency has an install script that was not approved
  (`Ignored build scripts: esbuild…`), so blocks must declare `allowBuilds` decisions.
- Images (`postgres:18.6-alpine`) and GitHub Actions (`actions/checkout@v7`) are versioned
  dependencies too; AGENTS.md §4.4 requires them in `versions/`.
- Fastify plugins need the validated environment (`DATABASE_URL`), which `buildApp()` did not
  receive.

## Decision

1. **Block fields.** `compose: { <service>: Service }` and `ci: { services, env, steps }`, where a
   `Service` is `{ image, environment, ports, healthcheck }` and `image` names an entry of
   `images` in `versions/matrix.json`. `{{name}}` in values is the project name. Unit manifests
   (templates and blocks) also take `allowBuilds: { <package>: boolean }`.
2. **Version matrix** gains `actions` (major tags) and `images` (exact tags).
3. **Engine-owned files**, generated in full and rewritten by `elyvan add`:
   - `docker-compose.yml` — every applied unit's `compose` services (same name and definition
     merge; a different definition is an error);
   - `.github/workflows/ci.yml` — only with the `ci` block: checkout, pnpm, Node from `.nvmrc`,
     `pnpm install --frozen-lockfile`, the contributed steps, then `check`, `typecheck`, `test`,
     `build`, with the contributed services and environment;
   - `allowBuilds` in `pnpm-workspace.yaml` (added, never removed, by `add`).
4. **Fastify** `buildApp({ env, server })` decorates `app.env`; shared plugins use
   `fastify-plugin` so their decorations reach sibling plugins.
5. **`database`** (Fastify first): Drizzle + `pg`, `src/plugins/database.ts` (decorates `app.db`,
   readiness check, closes the pool), `pnpm db:generate` / `pnpm db:migrate` (the project script
   applies only drizzle-kit migrations and does nothing until the first one exists, LES-008), a
   PostgreSQL dev service and CI service. The E2E harness starts `docker-compose.yml` on free host
   ports and copies `.env.example` to `.env` before testing.

## Consequences

- Positive: development services, CI and dependency builds compose across blocks with one source of
  versions; `database` is validated against a real PostgreSQL in E2E and CI.
- Negative: the generated CI workflow is not executed by this repository's E2E (its steps are the
  same commands the harness runs); `database` supports Fastify only for now.
- Follow-ups: `database` for Next.js and Astro server code; a JSON Schema for the new fields.
