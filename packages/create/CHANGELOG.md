# @elyvan-platform/create

## 0.10.0

### Minor Changes

- d33d169: Every project now gets the `grill-me` and `grilling` skills (from `mattpocock/skills`, MIT). The
  generated `AGENTS.md` makes stage 1 of the model workflow start by grilling the user on open
  decisions; the agent stops after each round and waits for the answers (in non-interactive mode it
  still writes the questions, answers them itself and records both), then runs planning (Opus)
  and implementation (Sonnet) in sub-agents. `elyvan new plan`, `framing` and `spec` guidance point
  to `grilling` too.

### Patch Changes

- Updated dependencies [f6753a2]
- Updated dependencies [1f8a8f4]
- Updated dependencies [d33d169]
- Updated dependencies [02fc65a]
- Updated dependencies [196ce27]
  - @elyvan-platform/cli@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [4735951]
- Updated dependencies [262f0cd]
  - @elyvan-platform/cli@0.9.0

## 0.8.0

### Minor Changes

- c2405b8: New `elyvan init --shape single|monorepo` sets up an existing, empty repository in place: `elyvan.json`, the base of the shape, the AI kit with the `elyvan-cli` skill and supporting docs. A monorepo may now have no apps (add them with `elyvan add app`). It never overwrites files, does not install and does not touch git (ADR 0027). Projects also get `docs/plans/README.md` and `docs/adr/README.md`.
- 607ed3c: Generated projects run `elyvan doctor` after every install when the CLI is available (root `postinstall`, never fails the install; ADR 0026). Projects created earlier can add the script from a new project; `elyvan doctor` lists it as missing until then.

### Patch Changes

- 526184f: Generated `AGENTS.md` and the `project-conventions` skill now tell agents to always add apps, packages and blocks with `elyvan add`, never by hand. A new `elyvan-cli` skill (installed in every project) maps each task to its command. Plans with several phases are written to disk with per-phase status and a header (`Status`, `Resume prompt`, `Next step`) so that new sessions offer to resume open plans.
- Updated dependencies [526184f]
- Updated dependencies [c2405b8]
- Updated dependencies [607ed3c]
  - @elyvan-platform/cli@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [04abd41]
- Updated dependencies [0359c8f]
- Updated dependencies [14a81fa]
  - @elyvan-platform/cli@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies [1438390]
- Updated dependencies [01a6386]
- Updated dependencies [1ae161e]
- Updated dependencies [5f803ff]
  - @elyvan-platform/cli@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [e8f7b6c]
- Updated dependencies [c6343d7]
- Updated dependencies [518d264]
- Updated dependencies [4717beb]
- Updated dependencies [5fb8a01]
  - @elyvan-platform/cli@0.5.0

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

### Patch Changes

- Updated dependencies [cccfa1b]
- Updated dependencies [8ba2a12]
  - @elyvan-platform/cli@0.4.0

## 0.3.0

### Minor Changes

- fce7a01: Generated projects get a `docs/development.md` with:
  - the first-run commands, including starting the development services, migrating and creating the
    storage bucket;
  - what each service is for;
  - what every script added by a block does.
  
  `elyvan add` keeps the file up to date, and recreates it in projects made by an older version.

### Patch Changes

- Updated dependencies [fce7a01]
  - @elyvan-platform/cli@0.3.0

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

### Patch Changes

- Updated dependencies [08df619]
- Updated dependencies [5133183]
- Updated dependencies [5910405]
- Updated dependencies [284be7b]
- Updated dependencies [e694ce3]
- Updated dependencies [f6938f4]
- Updated dependencies [6b76e35]
- Updated dependencies [004d3db]
- Updated dependencies [a4085e5]
- Updated dependencies [c883092]
- Updated dependencies [d6f53b5]
- Updated dependencies [ff90ac0]
- Updated dependencies [9331f3a]
- Updated dependencies [1bcb5f5]
- Updated dependencies [1bbf45c]
- Updated dependencies [765b22d]
  - @elyvan-platform/cli@0.2.0

## 0.1.0

### Minor Changes

- efe4161: First release of the `elyvan` CLI skeleton: `elyvan info`, `elyvan list`, `--json`, `--help` and
  `--version`. `pnpm create @elyvan-platform` delegates to `elyvan create`, which is not available
  yet and says so.

### Patch Changes

- d0d4f6c: Ship a proprietary `LICENSE` matching the `UNLICENSED` package metadata.
- Updated dependencies [efe4161]
- Updated dependencies [d0d4f6c]
  - @elyvan-platform/cli@0.1.0
