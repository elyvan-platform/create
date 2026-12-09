# @elyvan-platform/cli

## 0.10.0

### Minor Changes

- 1f8a8f4: `elyvan add package <name>` now creates an empty internal package with any name (ADR 0031).
- d33d169: Every project now gets the `grill-me` and `grilling` skills (from `mattpocock/skills`, MIT). The
  generated `AGENTS.md` makes stage 1 of the model workflow start by grilling the user on open
  decisions; the agent stops after each round and waits for the answers (in non-interactive mode it
  still writes the questions, answers them itself and records both), then runs planning (Opus)
  and implementation (Sonnet) in sub-agents. `elyvan new plan`, `framing` and `spec` guidance point
  to `grilling` too.
- 02fc65a: New blocks for Next.js and Expo in monorepos (ADR 0030): `query` (TanStack Query, brings
  `api-client`) and `forms` (React Hook Form with Zod, brings `domain`).
  
  Next.js and Expo apps now render an engine-owned `src/providers.tsx` around the app. In projects
  generated earlier, run `elyvan sync` and wrap the root layout's content in `<Providers>` by hand.
- 196ce27: New `worker` app template (ADR 0031): a background service on Fastify with only `/health`,
  `/ready` and `/version`, for use with `jobs`, `database` and the other server blocks without
  public routes.

### Patch Changes

- f6753a2: Generated projects now use `better-auth` and `@better-auth/oauth-provider` 1.7.30 (was 1.7.11).

## 0.9.0

### Minor Changes

- 4735951: Add the `cloudflare` block: deploy Next.js (OpenNext) and Astro apps to Cloudflare Workers within
  the free plan. Next.js is updated to 16.5.1. In a project generated earlier, add `.open-next`,
  `.wrangler` and `.dev.vars*` to `.gitignore` after adding the block.
- 262f0cd: Add the `mcp` block: an MCP server for Fastify apps, one file per tool, with Better Auth as its
  OAuth server. Access is granted per user with `pnpm mcp:grant <email>`.

## 0.8.0

### Minor Changes

- c2405b8: New `elyvan init --shape single|monorepo` sets up an existing, empty repository in place: `elyvan.json`, the base of the shape, the AI kit with the `elyvan-cli` skill and supporting docs. A monorepo may now have no apps (add them with `elyvan add app`). It never overwrites files, does not install and does not touch git (ADR 0027). Projects also get `docs/plans/README.md` and `docs/adr/README.md`.
- 607ed3c: Generated projects run `elyvan doctor` after every install when the CLI is available (root `postinstall`, never fails the install; ADR 0026). Projects created earlier can add the script from a new project; `elyvan doctor` lists it as missing until then.

### Patch Changes

- 526184f: Generated `AGENTS.md` and the `project-conventions` skill now tell agents to always add apps, packages and blocks with `elyvan add`, never by hand. A new `elyvan-cli` skill (installed in every project) maps each task to its command. Plans with several phases are written to disk with per-phase status and a header (`Status`, `Resume prompt`, `Next step`) so that new sessions offer to resume open plans.

## 0.7.0

### Minor Changes

- 0359c8f: New `tailwind` block for Next.js apps (Tailwind v4 with shadcn theme variables). Next.js apps now import a generated `src/app/globals.css` that collects the stylesheets blocks add under `src/app/styles/`, and the base `biome.json` enables Tailwind directives. Next.js projects created before this release need `import "./globals.css";` in `src/app/layout.tsx` before `elyvan add tailwind` takes effect.
- 14a81fa: The `ui` package is now shadcn/ui-style: its `Button` uses Tailwind, `class-variance-authority` and `tailwind-merge` instead of CSS Modules (new variants `destructive` and `outline`). Apps using it need the `tailwind` block; with both present the app stylesheet scans `packages/ui` automatically. Existing projects keep their old `ui` until it is replaced by hand.

### Patch Changes

- 04abd41: Generated agent instructions now require planning each task with the latest Opus (Claude) or Astra (OpenAI), implementing with the latest Sonnet or Sol, and committing every task.
  
  Existing projects: run `elyvan ai sync --dry-run` to see the outdated AI kit files, then `elyvan ai sync --overwrite` to update them (this replaces the whole file, so local edits to `AGENTS.md`, `CLAUDE.md` and the other kit files are lost). `elyvan doctor` now warns when kit files are missing or outdated.
  
  Generated `AGENTS.md` also carries the default stack (shadcn/ui, Tailwind, TanStack Query, Zustand, React Hook Form with shared Zod models, Testing Library, Swagger, Redis, Railway, Cloudflare R2 and backups, Sentry). Pieces marked "planned" have no block yet.

## 0.6.0

### Minor Changes

- 1438390: The `audit` block now records Better Auth actions automatically:
  
  - **Sign-in and accounts.** Sign-ins and failed sign-ins, second factors, sign-ups, sign-outs and
    password resets.
  - **Admin actions.** Role changes, bans, session revocations, password changes and removals.
  - **Tenants.** Tenant creation, invitations, accepted invitations, role changes and removals,
    with the tenant id.
  
  The actor is the user of the session that made the change, and failed attempts never store the
  email.
- 01a6386: `mobile-auth` supports sign-in with a second factor.
  
  - **Signing in.** When the account has a second factor, `auth.signIn()` returns `two-factor`.
    The new `/two-factor` screen then completes the sign-in with a code from the authenticator app
    or a backup code.
  - **API change (`auth` block).** The API accepts Better Auth's pending second-factor cookie in
    `X-Two-Factor-Cookie`, only on `/two-factor/verify-*`, so native apps can finish the sign-in.
- 1ae161e: Projects with the `docker` block get a generated `docker-compose.prod.yml` for self-hosting:
  
  - **Apps.** Every app with a Dockerfile, with its settings in `<app>/.env.production`, a
    healthcheck on `/ready` and restarts. The host port comes from `<APP>_PORT`.
  - **Database.** PostgreSQL on a persistent volume, with a one-shot `<app>-migrate` service that
    runs `pnpm db:migrate` before each app that uses the database starts.
  
  `docs/development.md` gains a "Self-hosting" section with the steps, and `elyvan sync` adds both
  to existing projects.
- 5f803ff: Tenant invitations can be accepted from the web app.
  
  - **The email.** With `email`, the invitation email links to `INVITATION_URL/<id>`.
    `INVITATION_URL` is a new `tenancy` variable, defaulting to
    `http://localhost:3001/invitations`.
  - **The page.** `web-auth`'s `/invitations/<id>` shows the invitation to its recipient, who can
    accept or decline it.
  - **Signing in first.** Sign-in, sign-up, two-factor and email verification return to the page
    afterwards (a `next` path, restricted to the same site).
  - **`GET /auth/features`** also reports `tenancy`.

## 0.5.0

### Minor Changes

- e8f7b6c: New `audit` block for Fastify APIs with `auth`: an append-only audit log.
  
  - **Writing events.** `recordAudit(tx, actorOf(request), event)` writes an event in the same
    transaction as the change, so the event and the change succeed or fail together.
  - **Who acted.** The actor is the signed-in user, `anonymous`, or a system actor for jobs. The
    request id is recorded, and the client IP only as an HMAC.
  - **Sanitising.** Secrets, emails and IP addresses are removed before writing.
  - **Reading.** Superusers read the log through `GET /admin/audit-events`, with filters and cursor
    pagination.
- c6343d7: Next.js and Expo apps can now sign users in to an API with the `auth` block:
  
  - **`web-auth` (Next.js).** Adds sign-in, sign-up, password reset and account pages. A
    same-origin proxy forwards `/api/auth/*` to `API_URL`, so the session cookie belongs to the web
    app. `getIdentity()`, `requireIdentity()` and `sessionHeaders()` are available to server code.
  - **`mobile-auth` (Expo).** Adds sign-in, sign-up and account screens, plus `useAuth()`. The
    session token is sent as `Authorization: Bearer` and kept in SecureStore.
  
  Other changes:
  
  - `auth` ignores cookies on requests that cannot come from a browser page: those with a bearer
    token, and state-changing requests without `Origin` or `Referer`. A native app's cookie jar
    therefore no longer triggers Better Auth's browser checks.
  - `AUTH_TRUSTED_ORIGINS` defaults to `http://localhost:3001`, the web app's development origin.
  - `src/env/public.ts` is now generated in Expo apps; `elyvan sync` updates existing ones.
  - `next dev` runs on port 3001, so it no longer collides with an API on 3000.
- 518d264: New `jobs` block for Fastify APIs: background jobs and cron schedules stored in PostgreSQL
  (pg-boss), with no extra service.
  
  - **Defining jobs.** Each job is declared with `defineJob()` in `src/jobs/handlers/`, with a Zod
    schema for its data, retries with backoff and an optional cron schedule.
  - **Sending jobs.** `app.jobs.send()` validates the data before queueing the job.
  - **Workers.** `JOBS_WORKER=false` makes an instance only send jobs, so the handlers can run in a
    separate service.
  
  Add it with `elyvan add jobs --app <api>`; it brings `database` if the app lacks it.
- 4717beb: Fastify APIs get request ids and a correct client IP behind proxies, and a new `rate-limit`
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
- 5fb8a01: `web-auth` supports two-factor authentication for APIs with the `security` block:
  
  - **Signing in.** When the account has a second factor, sign-in continues on
    `/sign-in/two-factor`, with a code from the authenticator app or a backup code.
  - **Enrolment.** `/account/two-factor` sets up a second factor: it shows the authenticator link
    and key, and the backup codes.
  - **Superusers.** Those who still need a second factor are sent there by `requireIdentity()`.
    `getSession()` tells that state apart.
  
  The `auth` block answers `GET /auth/features` (`{ twoFactor }`), so `web-auth` offers
  two-factor setup only when the API has `security`.

## 0.4.0

### Minor Changes

- cccfa1b: With the `auth` and `email` blocks, the verification email is now sent at sign-up, and an
  unverified address cannot sign in. Set `AUTH_REQUIRE_EMAIL_VERIFICATION=false` to allow it.
- 8ba2a12: Adds `elyvan sync`, which regenerates the files elyvan owns, such as `docker-compose.yml`, the CI
  workflow and `docs/development.md`, after you upgrade elyvan:
  - missing files are created;
  - files that differ are rewritten after confirmation (`--yes` skips it);
  - nothing else is touched.
  
  `elyvan doctor` now points to it.

## 0.3.0

### Minor Changes

- fce7a01: Generated projects get a `docs/development.md` with:
  - the first-run commands, including starting the development services, migrating and creating the
    storage bucket;
  - what each service is for;
  - what every script added by a block does.
  
  `elyvan add` keeps the file up to date, and recreates it in projects made by an older version.

## 0.2.0

### Minor Changes

- 08df619: Adds `elyvan add`: `add app <name> --template <id>` (monorepos), `add package <id>` and
  `add <capability> [--app <name>]` on an existing project. New files are created, `package.json`
  and the pnpm catalog get the entries they need and `elyvan.json` is updated; other existing files
  are never edited and are listed for review.
- 5133183: Adds the AI development kit. `elyvan create` now sets it up by default (`--ai none|standard|full`):
  `AGENTS.md` with adapters for Claude Code (`CLAUDE.md`, `.claude/skills`, `.claude/commands`),
  Codex and GitHub Copilot (`.github/copilot-instructions.md`, `.github/prompts`), per-area
  instructions, `lessons.md` and the stack skills of the project's templates; `full` adds process
  skills, a journal, change reports with `pnpm changes:check`, product approval and readiness gates.
  New commands: `elyvan ai init`, `elyvan skills list|add|update|remove` and
  `elyvan new <spec|plan|framing|adr|pr|readiness> <title>`. The skills catalogue is also installable
  with `npx skills add`.
- 5910405: Adds `elyvan ai sync`: changes the AI kit's level or agents and adds the skills the project's apps
  and blocks now imply. Files edited by hand are never deleted or replaced without asking
  (`--overwrite` replaces files that differ from the catalogue).
- 284be7b: Adds the Astro (server-rendered on Node, with `/health`, `/ready` and `/version`) and Expo (Expo
  Router, iOS and Android) templates, in single apps and monorepos. Generated projects now use
  TypeScript 6.0.3 and React 19.3.0, the versions Expo SDK 58 and `astro check` support.
- e694ce3: Adds the authentication layers for Fastify apps, on Better Auth: `auth` (email and password
  sessions by cookie or bearer token, platform roles, immediate revocation, `pnpm auth:promote`),
  `security` (TOTP with backup codes, mandatory for superusers, and step-up for sensitive actions),
  `tenancy` (tenants as organizations, resolved per route) and `permissions` (tenant roles and
  permission codes). Each layer ships integration tests (`pnpm test:integration`). `create` and
  `add` now generate the database migration after installing, and the `database` block keeps its
  tables in `src/db/schema/`.
- f6938f4: Adds the `ci` capability (a generated GitHub Actions workflow) and the `database` capability for
  Fastify (PostgreSQL with Drizzle, drizzle-kit migrations, a readiness check, a `docker-compose.yml`
  service and a CI service). Fastify's `buildApp()` now takes `{ env, server }` and exposes the
  validated environment as `app.env`.
- 6b76e35: `elyvan create` (and `pnpm create @elyvan-platform`) now generates projects: Fastify and Next.js
  apps, as a single app or in a pnpm + Turborepo monorepo with catalogs and a shared config package.
  Every app gets a Zod-validated environment with a generated `.env.example`, `/health`, `/ready` and
  `/version`, and uniform `dev`, `build`, `check`, `typecheck` and `test` scripts; `--with vitest`
  adds unit tests. Interactive by default, fully scriptable with flags, `--yes`, `--dry-run` and
  `--json`. `elyvan list` now shows the bundled templates and blocks.
- 004d3db: Adds the `docker` capability: a multi-stage Dockerfile for Fastify, Next.js and Astro apps, built
  from the project root (monorepo builds install only the app and its workspace dependencies), and a
  root `.dockerignore`. Also fixes `elyvan create` and `elyvan add` failing to install in CI
  environments, where pnpm freezes the lockfile by default.
- a4085e5: Adds `elyvan doctor`: checks `elyvan.json`, the Node.js and pnpm versions, missing files and
  `package.json` entries, and generated files that drifted, without changing anything (`--json` for
  CI; exits 1 when it finds problems).
- c883092: Adds the `email` block for Fastify apps: `app.email.send()` through Resend in production and SMTP
  to a local Mailpit inbox in development, with integration tests. With the auth layers it also
  sends password reset, email verification and tenant invitation emails.
- d6f53b5: Adds the `openrouter`, `telegram` and `github` integrations for Fastify apps: typed clients
  without vendor SDKs, a secret-checked Telegram webhook and a signature-verified GitHub webhook,
  with integration tests against local fakes.
- ff90ac0: Adds the `playwright` capability for Next.js and Astro apps: browser end-to-end tests against the
  production build (`pnpm e2e`, `pnpm e2e:install`), wired into the generated CI workflow after the
  build.
- 9331f3a: Adds the `railway` capability: Railway infrastructure as code with the official TypeScript SDK,
  one service per app built from its Dockerfile with a `/ready` healthcheck, and a PostgreSQL
  resource wired to apps that use the `database` capability. `pnpm railway:typecheck` validates the
  configuration.
- 1bcb5f5: Adds the `sentry` capability for Fastify apps: Sentry is preloaded before the app starts (so it can
  instrument Fastify) and stays inactive until `SENTRY_DSN` is set. Fastify apps gain a generated
  `src/instrument.ts`, preloaded by `dev` and `start`, that imports every module in
  `src/instrument/`.
- 1bbf45c: Adds the `storage` block for Fastify apps: `app.storage` on any S3-compatible service (AWS S3,
  Cloudflare R2) with signed upload and download URLs and a readiness check, RustFS in development,
  `pnpm storage:setup` to create the bucket, and integration tests.
- 765b22d: Adds the monorepo packages `domain` (shared types and Zod schemas), `api-client` (typed HTTP
  client with explicit errors and tests), `ui` (React components with CSS Modules and Radix) and
  `mobile-ui` (React Native components), through `create --with <package>` or
  `elyvan add package <package>`. Packages are consumed as TypeScript source by every app type.

## 0.1.0

### Minor Changes

- efe4161: First release of the `elyvan` CLI skeleton: `elyvan info`, `elyvan list`, `--json`, `--help` and
  `--version`. `pnpm create @elyvan-platform` delegates to `elyvan create`, which is not available
  yet and says so.

### Patch Changes

- d0d4f6c: Ship a proprietary `LICENSE` matching the `UNLICENSED` package metadata.
