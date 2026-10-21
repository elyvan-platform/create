# Implementation Progress

> Updated by the agent at the end of every phase (and when blocked).
> Plan: [`implementation-plan.md`](implementation-plan.md)

## Status

| Phase | Status | Last commit | Notes |
|---|---|---|---|
| 0.1 AI development docs | Done | `05af3ff` | AGENTS.md, adapters, instructions, skills, lessons, ADR 0001, templates |
| 0.2 Toolchain | Done | `5e9074b` | pnpm 12 workspace + catalog, Biome 2.5, TypeScript 7, Vitest 5, Node 24, CI |
| 0.3 Core ADRs | Done | `3307acf` | ADRs 0002–0005, all `Proposed` |
| 0.4 CLI skeleton and distribution | Done | `f9f5b4f` | 0.1.0 of both packages published to GitHub Packages; verified from the registry (V5) |
| 1a Engine, Fastify, Next.js, monorepo | Done | `bf9fa6c` | Engine, base layer, Fastify + Next.js, both shapes, wizard, `vitest`, E2E harness; 6/6 variants V4 locally and in CI |
| 1b Astro and Expo | Done | `0af11e0` | Astro (Node SSR) + Expo (platform-neutral); TS 6.0.3 / React 19.3.0; 9/9 variants pass locally and in CI |
| 2 AI kit | Done | `f9ee9d6` | `ai init`, `skills`, `new`, `create --ai`; 13 skills, 6 prompts; 9/9 variants locally, PR subset in CI |
| 3 `add` and tooling capabilities | Done | `a4085e5` | `add`, 4 packages, 6 capabilities, `doctor`; 14/14 locally, PR subset + Docker build in CI |
| 4 Authentication | Done | `e694ce3` | Better Auth (ADR 0014 A); `auth`, `security`, `tenancy`, `permissions` for Fastify (ADR 0015); 40 integration tests; 16/16 locally |
| 5 Services, integrations and polish | Done | `5910405` | `email`, `storage`, `openrouter`, `telegram`, `github`, `ai sync`; 18/18 locally and in CI |
| 6 Findings from using the published CLI | In progress | — | `docs/development.md` (PR #6), `elyvan sync` (PR #7), email verification (PR #9), `web-auth` and `mobile-auth` (PR #11), `jobs` (PR #13), `audit` (PR #14), `rate-limit` (PR #15), web two-factor (PR #16), `docker-compose.prod.yml` (PR #17), tenant invitations (PR #19), mobile two-factor (PR #21), audit auth events; ADRs 0018–0023 |

Statuses: `Pending`, `Next`, `In progress`, `Done`, `Done (partial)`, `Blocked`.

## Current

- **Phase:** all planned phases done (0–5).
- **Next step:** none in the implementation plan. Awaiting human review of the Proposed ADRs
  (0002–0013, 0015–0017) and of the follow-ups below; merging `phase-1a` into `main` and
  releasing are human decisions.
- **Known gaps (follow-ups, not blockers):** the auth layers, services and integrations support
  Fastify only, and web
  (Next.js) and Expo clients are not integrated yet (Expo SDK 58 client unverified); `database`
  and `sentry` support Fastify only (Next.js,
  Astro and Expo need template extension points); Next.js Docker images are large (~770 MB;
  `output: "standalone"`); generated CI and Railway configurations are type/syntax-checked but not
  executed against GitHub/Railway.
- **Follow-up for a human:** this repository's own `CLAUDE.md` links to `AGENTS.md` but does not
  import it (`@AGENTS.md`); Claude Code reads `AGENTS.md` only when no `CLAUDE.md` exists.

## Proposed ADRs awaiting human review

- [ADR 0002](../adr/0002-block-model.md) — block model, `block.json`, additive rules
- [ADR 0003](../adr/0003-elyvan-json-manifest.md) — `elyvan.json` manifest
- [ADR 0004](../adr/0004-version-matrix.md) — version matrix (catalogs in both shapes)
- [ADR 0005](../adr/0005-testing-strategy.md) — testing strategy
- [ADR 0006](../adr/0006-distribution-and-release.md) — distribution and release pipeline
- [ADR 0007](../adr/0007-engine-generation-details.md) — engine and generation details (assets,
  variants, `package.json` merge, env generation, `create` flags)
- [ADR 0008](../adr/0008-cli-runtime-dependencies.md) — Zod as the CLI's only runtime dependency;
  prompts on `node:readline`
- [ADR 0009](../adr/0009-astro-expo-and-version-constraints.md) — Astro and Expo templates; React
  follows the Expo SDK, generated TypeScript 6.0.3 (Expo + `astro check`)
- [ADR 0010](../adr/0010-ai-kit.md) — AI kit: catalogue, levels, adapters, `ai` section of
  `elyvan.json`, `skills` in unit manifests
- [ADR 0011](../adr/0011-add-by-replanning.md) — `elyvan add` replans the project from `elyvan.json`
  and applies the difference
- [ADR 0012](../adr/0012-workspace-packages.md) — packages as TypeScript source; `ui` with CSS
  Modules instead of Tailwind
- [ADR 0013](../adr/0013-service-and-ci-contributions.md) — `compose`, `ci` and `allowBuilds`
  contributions; images and actions in the matrix; `buildApp({ env })`
- [ADR 0014](../adr/0014-authentication-better-auth-spike.md) — Better Auth coverage matrix;
  **Accepted: option A** (Better Auth with its standard session model)
- [ADR 0017](../adr/0017-ai-sync.md) — `elyvan ai sync`: re-level, change agents, add implied
  skills; never deletes or replaces edited files silently
- [ADR 0016](../adr/0016-service-blocks-and-combined-files.md) — `email`, `storage` (RustFS
  instead of MinIO), integrations, `with/<block>/` files, identical shared files
- [ADR 0015](../adr/0015-authentication-layers.md) — the four auth layers: composition through
  `src/auth/features/`, guards, step-up, tenant resolution, `afterInstall`, integration tests
- [ADR 0018](../adr/0018-generated-development-doc.md) — generated `docs/development.md`, `setup`
  and `scriptDescriptions` in `block.json`, and `elyvan sync`
- [ADR 0019](../adr/0019-auth-clients.md) — `web-auth` (same-origin proxy) and `mobile-auth`
  (bearer token in SecureStore); bearer requests drop cookies; `publicEnvPrefix`
- [ADR 0020](../adr/0020-jobs.md) — `jobs` on pg-boss (its own `pgboss` schema, outside
  drizzle-kit), typed definitions in `src/jobs/handlers/`, `JOBS_WORKER`
- [ADR 0021](../adr/0021-audit.md) — `audit`: events in the change's transaction, sanitised
  values, hashed IP, superuser read API; no automatic auth events yet
- [ADR 0022](../adr/0022-rate-limits-request-ids.md) — `x-request-id` and `TRUST_PROXY_HOPS` in
  the Fastify template; `rate-limit` (in-memory counters, `limit()`, per-account sign-in limit)
- [ADR 0023](../adr/0023-production-compose.md) — engine-owned `docker-compose.prod.yml`
  (`<name>-prod`, one-shot `<app>-migrate`, `postgres-data` volume, `.env.production` per app)

## Log

- 2026-10-17 — Discovery, plan and Phase 0.1 completed in a pairing session.
- 2026-10-18 — Phase 0.2: root workspace. Local Node is 22 by default; use `nvm use` (Node 24
  ships pnpm 12 globally). Corepack 0.34 cannot run pnpm 12, so CI uses `pnpm/action-setup`.
  Validation V0/V1 boundary: `check`, `typecheck`, `test`, `build` pass with no packages yet.
- 2026-10-18 — Phase 0.2 CI green on GitHub (run 39080082657). Phase 0.3: ADRs 0002–0005 written
  as `Proposed`.
- 2026-10-18 — Phase 0.4: `@elyvan-platform/cli` (info, list, --json, --help, --version; no
  runtime deps) and `@elyvan-platform/create`; Changesets fixed group; `Release` workflow.
  CI green (run 39080571884). Packed tarballs work in clean projects (V2 for the CLI artifact).
  Blocked on publish: merge to `main`, Actions PR permission, `read:packages` token, and the
  MIT `LICENSE` vs `UNLICENSED` conflict.
- 2026-10-18 — Resume attempt: `BLOCKED.md` had been deleted (`716da5e`) but the registry returns
  404 for both packages; `Release` runs only opened "Version Packages" PR #2 (still open) and
  the MIT `LICENSE` vs `UNLICENSED` conflict remains. 0.4 not marked Done; `BLOCKED.md` restored.
- 2026-10-18 — Phase 0.4 Done. License replaced with a proprietary notice (`d0d4f6c`), PR #2
  merged and `Release` published 0.1.0 of both packages. V5 in a clean directory (Node 24.11.0,
  pnpm 12.14.0): `pnpm create @elyvan-platform --help` → `Usage: elyvan create [name] [options]`
  (pnpm forwards `--help`); `pnpm dlx @elyvan-platform/cli --version` → `0.1.0`. `main` merged
  into `phase-1a`; `BLOCKED.md` removed. Phase 1a started.
- 2026-10-18 — Phase 1a: engine (plan → validate → apply; rendering, `package.json` merge,
  catalogs, env generation, `elyvan.json`), base layer, single and monorepo shapes, Fastify and
  Next.js templates, `env`/`config`/`vitest` blocks, `create` wizard + flags, E2E harness and CI
  jobs (PR subset on push, full matrix nightly/on `versions/`). Versions checked on the registry:
  Next.js 16.4.2 builds with TypeScript 7.0.2. Local E2E full matrix: 6/6 variants pass generate →
  install → check → typecheck → test → build → tree unchanged → smoke (V4). Correction to the 0.2
  log: the local global pnpm is 10.20.0, not 12; its managed 12.14.0 copy breaks Turborepo
  (LES-009), so local runs use a directly installed pnpm 12.14.0.
- 2026-10-18 — Phase 1a confirmed in CI on `bf9fa6c`: `quality` and `e2e (PR subset)` (run
  39172501086) and `e2e (full matrix)` (run 39172501175) green. Phase 1b started.
- 2026-10-18 — Phase 1b: Expo check done first — `expo export` for iOS and Android works on Linux
  with pnpm's isolated linker and catalogs, so Expo stays platform-neutral (no Android-first
  fallback). Expo SDK 58 pins React 19.3.0 and expects TypeScript ~6.0.3; `@astrojs/check` supports
  TypeScript ≤ 6, so the matrix moved to React 19.3.0 and TypeScript 6.0.3 (ADR 0009). Astro 7.4
  template (Node SSR, endpoints, `astro check`) and Expo 58 template (Expo Router, `publicEnv`);
  `vitest` supports Astro. Local full matrix: 9/9 variants pass (V4 for servers; Expo V3 with
  `expo export`, device runtime not validated).
- 2026-10-18 — Phase 1b confirmed in CI on `0af11e0`: `quality` and `e2e (PR subset)` (run
  39173361294) and `e2e (full matrix)` (run 39173361330) green.
- 2026-10-18 — Phase 2 started: explored `product-factory` skills/templates/governance and the
  `skills` CLI; wrote the `ai-kit/` catalogue content. Paused at a usage limit; checkpoint commit.
- 2026-10-19 — Phase 2 done: full governance files (journal, change reports + validator,
  product approval, readiness gates), ADR 0010, engine `planAiKit` (skills from unit manifests,
  `.claude/skills` symlink, commands rendered from prompts), `elyvan ai init`, `skills
  list|add|update|remove`, `new`, and `create --ai` (default `standard`). Validation: 78 unit
  tests; local full E2E matrix 9/9 (new `ai kit` step checks each agent's entry points;
  `monorepo-all` uses `--ai full` and runs `changes:check`); validator rejects a bad change
  folder; `skills@1.7.2 add <ai-kit> --list` lists all 13 skills and `--skill … -a claude-code -a
  codex -y` installs into `.claude/skills` and `.agents/skills`. Agent runtime (an agent
  actually loading the files) not validated.
- 2026-10-19 — Phase 2 confirmed in CI on `f9ee9d6`: `quality` and `e2e (PR subset)` green (run
  39176236052); the full matrix runs nightly.
- 2026-10-19 — Phase 3a: `elyvan add app | package | <capability> [--app]` by replanning from
  `elyvan.json` (ADR 0011); per-app blocks in the specification. 85 unit tests; local full E2E
  matrix 11/11 including `add-to-single` (`add vitest`) and `add-to-monorepo` (`add app web`,
  `add app mobile`, `add vitest --app web`), both in the PR subset.
- 2026-10-19 — Phase 3b: packages `domain`, `api-client`, `ui`, `mobile-ui` (raw TypeScript
  source, no build step). Spike: a source package is consumed by Fastify (tsc keeps the import;
  Node strips types at runtime from the package's real path), Next.js, Astro and Expo — typecheck,
  build and `/health` all passed. `ui` uses CSS Modules + `@radix-ui/react-slot` instead of
  Tailwind, so it needs no app configuration (ADR 0012). E2E: `monorepo-all` (`--with` all four)
  and `add-to-monorepo` (`add package api-client`) pass; `api-client` runs 4 `node:test` tests.
- 2026-10-19 — Process slip: `765b22d` was committed and pushed with `pnpm check` failing (the
  version matrix had been rewritten by a script without Biome formatting; the check ran in a `;`
  chain). Fixed in `297832c` (its `style` type is not in the allowed commit types; history is not
  rewritten). Commits are now chained behind the checks with `&&`. CI green on `297832c` (run
  39177256074).
- 2026-10-19 — Phase 3c (part 1): `ci` (engine-generated `.github/workflows/ci.yml`) and
  `database` for Fastify (Drizzle + pg, readiness check, `db:generate` / `db:migrate`, compose and
  CI PostgreSQL services) — ADR 0013. pnpm 12 fails installs on unapproved build scripts, so units
  declare `allowBuilds` (`esbuild: false` for drizzle-kit). Fastify `buildApp({ env, server })`.
  Harness: `.env` from `.env.example`, compose services on free ports (local 5432 is busy),
  `db:migrate`, then the pipeline. Full matrix 12/12 locally; generated `ci.yml` and compose file
  parse as YAML and `docker compose config` accepts the file; the full drizzle flow (table →
  `db:generate` → `db:migrate` → table exists) verified against PostgreSQL 18.6. The generated CI
  workflow itself is not executed (not pushed to GitHub).
- 2026-10-19 — Phase 3c (part 2): `docker` (+ `docker-context` for the root `.dockerignore`): one
  Dockerfile template for Fastify, Next.js and Astro on `node:24.16.0-alpine`, context = project
  root, filtered install/build in monorepos, `pnpm start` as PID 1 (stops immediately on SIGTERM).
  Harness: `docker build` per app and the endpoint smoke against the container (host network,
  app `.env`). CI `e2e` on `f6938f4` failed: with `CI=true` pnpm freezes the lockfile, so the
  second `elyvan add` could not install; `create` and `add` now pass `--no-frozen-lockfile`.
  Local full matrix with `CI=true`: 13/13 (4 images built and smoke-tested, Fastify containers
  reach PostgreSQL). Follow-up: Next.js images are ~770 MB; `output: "standalone"` would shrink them.
- 2026-10-19 — Phase 3c (part 3): `railway` with Railway's TypeScript SDK (`railway/iac`,
  experimental API; fields read from the SDK 3.16.0 types): user-owned `.railway/railway.ts`
  (project, repository) and engine-owned `.railway/services.ts` (one Dockerfile service per app,
  `/ready` healthcheck, PostgreSQL with a typed `DATABASE_URL` reference for database apps).
  `pnpm railway:typecheck` passes on the create and add paths. `railway config plan/apply` not
  executed (needs a Railway account and project).
- 2026-10-19 — Phase 3c (part 4): `sentry` for Fastify. Sentry SDK 11.8.0's
  `setupFastifyErrorHandler` is a deprecated no-op (checked in its types): errors are captured by
  `fastifyIntegration`, which needs Sentry initialised before Fastify loads. Fastify gained a
  template extension point — engine-owned `src/instrument.ts` importing `src/instrument/*`,
  preloaded with `node --import` by `dev` and `start` (`instrumentationIndex` in `template.json`).
  Spike: a throwing route's error reached a local fake Sentry endpoint as an envelope. Next.js,
  Astro and Expo are not supported yet: they need extension points in `next.config.ts` /
  `instrumentation.ts`, `astro.config.ts` and the Expo root layout. Local full matrix with
  `CI=true` 13/13.
- 2026-10-19 — Phase 3c (part 5): `playwright` for Next.js and Astro (`e2e/*.e2e.ts` so Vitest and
  `node --test` ignore them; `webServer` runs `pnpm start`; Playwright merges `webServer.env` over
  `process.env`, checked in its source). CI steps gained `phase` (`setup` / `verify`). E2E: 2
  Chromium tests pass on the create (Next.js) and add (Astro) paths. CI green on `9331f3a` (run
  39179307866), which built a Docker image in CI. Local full matrix with `CI=true` 14/14.
- 2026-10-19 — Phase 3d: `elyvan doctor` (manifest, Node/pnpm versions, missing files and
  `package.json` entries, drifted engine-owned files; never repairs; exits 1 on problems). The
  harness runs it on every variant. 87 unit tests; local full matrix with `CI=true` 14/14 with
  `doctor` clean on every create and add path. Phase 3 done.
- 2026-10-19 — Phase 3 confirmed in CI on `a4085e5`: `quality` and `e2e (PR subset)` green (run
  39180657339).
- 2026-10-19 — Phase 4.1: Better Auth spike. Current model read from `product-factory`; Better
  Auth 1.7.11 checked in its official docs and in an executable spike (bearer sessions, TOTP
  enrolment, 2FA gate holds — the bearer token sent on a gated sign-in does not resolve to a
  session —, second factor via the `two_factor` cookie, immediate revocation, 900 s EdDSA JWT +
  JWKS; `/refresh-token` is for OAuth-provider tokens). Coverage matrix and options A/B/C in ADR
  0014: one structural loss (refresh rotation/replay detection), two buildable gaps (role-mandated
  MFA, step-up), Expo SDK 58 unverified. Blocked on the human decision (`BLOCKED.md`).
- 2026-10-19 — Phase 4.1 decided by a human: option A (adopt Better Auth), following its standard
  session model; losing refresh-token rotation/replay detection is accepted. ADR 0014 Accepted,
  `BLOCKED.md` removed. Phase 4.2 unblocked.
- 2026-10-19 — Phase 4.2: four Fastify blocks on Better Auth 1.7.11 (ADR 0015). `auth`: sessions
  by cookie or bearer token read from the database on every request (immediate revocation),
  `superuser`/`user` through the admin plugin (impersonation disabled), `authenticate`,
  `requireSuperuser`, `/me`, `auth:promote`. `security`: TOTP + backup codes, mandatory for
  superusers (enrolment-only session until enrolled, admin API closed), no trusted devices,
  `POST /step-up` bound to the session with per-route maximum age and revocation after five wrong
  codes. `tenancy`: organizations resolved by slug with membership (404 for non-members, client
  tenant ids ignored, no superuser bypass). `permissions`: `src/auth/permissions.ts` shared by the
  organization API and `requirePermission`. Engine: `afterInstall` (create/add run `db:generate`),
  `database` schema moved to `src/db/schema/`, `drizzle/` ignored by Biome, Fastify plugins
  ordered by `fastify-plugin` dependencies, env descriptions ≤ 80 characters. Better Auth `before`
  hooks do not see bearer sessions, so the policies are Fastify guards. 40 integration tests pass
  against PostgreSQL 18.6 in a CLI-generated project; 97 unit tests. E2E: `fastify-auth` (PR
  subset) and `add-auth-to-monorepo` (four `add` steps, Docker images); the harness runs the
  steps `create` reports as pending and `test:integration`.
- 2026-10-19 — Phase 4 confirmed in CI on `e694ce3`: `quality` and `e2e (PR subset)` green (run
  39236738756, includes `fastify-auth` with integration tests against the CI PostgreSQL service)
  and `e2e (full matrix)` green (run 39236738541, 16 variants). Phase 4 done.
- 2026-10-19 — Phase 5 (part 1): `email` for Fastify (ADR 0016): Resend in production, SMTP to
  Mailpit (v1.31.6, compose and CI service) in development and tests. New engine feature:
  `with/<block>/` files applied only when both blocks are present; `email` uses it to give the auth
  layers password reset, email verification and invitation emails (`AuthFeature.emailSender`).
  Image tags may start with `v`. Harness: one port override per compose service. E2E:
  `fastify-services` (PR subset), and `email` added to `fastify-auth` and `add-auth-to-monorepo`;
  47 integration tests pass in the auth + email combination; 99 unit tests.
- 2026-10-19 — Phase 5 (part 2): `storage` for Fastify (ADR 0016): any S3-compatible service with
  signed upload and download URLs, `/ready` on the bucket, `pnpm storage:setup`. Deviation:
  MinIO has no images on Docker Hub any more, so development and CI use RustFS 1.0.3. 5
  integration tests pass against RustFS; `fastify-services` (email + storage + docker) passes E2E.
- 2026-10-19 — Phase 5 (part 3): integrations for Fastify (ADR 0016): `openrouter` (chat and
  Zod-validated JSON), `telegram` (client, secret-checked webhook, `telegram:webhook`), `github`
  (REST client, HMAC-verified webhook on the raw body). Fetch-based, no vendor SDKs; tests against
  a local fake server shared byte for byte (the engine now accepts identical files from several
  units). 11 integration tests pass; `fastify-integrations` (create + `add github`) passes E2E.
- 2026-10-19 — Phase 5 (part 4): `elyvan ai sync` (ADR 0017): plans the kit as recorded and as
  requested, creates missing files, deletes unwanted files only when unchanged (keeps and lists
  edited ones), lists differing files and replaces them only with `--overwrite`, keeps
  `skills add` extras, removes `changes:check` when leaving `full`. 3 CLI tests (103 unit tests).
- 2026-10-19 — Phase 5 confirmed in CI on `5910405`: `quality` and `e2e (PR subset)` green (run
  39240597314) and `e2e (full matrix)` green (run 39240649699, workflow_dispatch, 18 variants).
  Phase 5 done; every phase of the implementation plan is done.
