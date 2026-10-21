# Elyvan CLI — Implementation Plan

> Status: Approved
> Date: 2026-10-17
> Decisions: [`docs/discovery/cli-decisions.md`](../discovery/cli-decisions.md)

## 1. Repository structure

```text
create/
├── AGENTS.md, CLAUDE.md, .github/   # AI development docs for this repository (Phase 0)
├── packages/
│   ├── cli/       # @elyvan-platform/cli    → `elyvan` bin (engine + commands)
│   └── create/    # @elyvan-platform/create → thin wrapper for `pnpm create @elyvan-platform`
├── templates/     # common base layer + apps (nextjs, astro, fastify, expo) + monorepo shape
├── blocks/        # packages, capabilities and integrations, each described by block.json
├── ai-kit/        # AGENTS/adapter templates, skills catalogue, prompts, document templates
├── versions/      # version matrix (source for generated pnpm catalogs)
├── tests/e2e/     # generation harness
└── docs/          # discovery, adr, plan
```

Two packages are required because `pnpm create @scope` resolves to `@scope/create`, while the `elyvan` bin needs a package that can be installed globally. The engine stays inside `cli`; no further packages without a real need.

## 2. Design principle: additive by construction

Capabilities add files instead of editing existing code:

- Fastify plugins are auto-registered from a folder.
- The environment schema is composed from one file per capability, merged by an index.
- Compose services, CI jobs and Railway configuration are generated from `block.json` declarations.
- Structured edits are limited to JSON/YAML (`package.json`, workspace, `turbo.json`, `tsconfig`).

Each `block.json` declares: supported templates, required blocks, files, npm dependencies (via catalog), environment variables, compose services, CI steps and related skills.

## 3. Phases

### Phase 0 — Foundations

- **0.1 AI development docs:** `AGENTS.md` (canonical), adapters for Claude Code and GitHub Copilot (Codex reads `AGENTS.md`), per-area instructions (`cli`, `templates`, `blocks`, `skills`, `testing`, `typescript`), repository skills (`add-template`, `add-capability`, `bump-version-matrix`, `validate-generation`, `release`), `lessons.md` seeded from applicable `product-factory` lessons, `docs/adr/`, document templates. Governance level: `standard` + ADRs (no change reports or journal).
- **0.2 Toolchain:** pnpm workspace, Biome, TypeScript, Vitest, Node 24, CI.
- **0.3 Core ADRs:** block model and additive principle, `elyvan.json` schema, version matrix, testing strategy.
- **0.4 CLI skeleton and distribution:** `elyvan info`, `elyvan list`, `--json`; publishing to GitHub Packages.

**Exit criteria:** `pnpm create @elyvan-platform --help` works from the registry in a clean environment.

### Phase 1a — Engine, Fastify, Next.js, monorepo

- Engine: file rendering and placeholders, structured edits, manifest, block dependency resolution.
- Common base layer and operational contract (Zod env, `/health`, `/ready`, `/version`, uniform scripts).
- Templates: Fastify and Next.js (single app).
- Monorepo shape: pnpm + Turborepo + catalogs + `config` package + `@<project>/*` scope.
- Interactive wizard and flags / `--yes`; optional `git init` and install.
- `vitest` capability.
- E2E harness covering everything above.

**Exit criteria:** every generated variant passes install → check → typecheck → test → build, plus a `/health` smoke test for servers.

### Phase 1b — Astro and Expo

- Starts with a short check of platform-neutral Expo setup (fallback: Android-first).
- Templates: Astro and Expo (single app and inside monorepo).
- Expo validation in CI: typecheck + `expo export`; runtime on device explicitly declared as not validated.

**Exit criteria:** same as 1a for all four templates.

### Phase 2 — AI kit

- `elyvan ai init` with governance levels `none` / `standard` / `full` and adapters for Claude Code, Codex and Copilot.
- Skills catalogue: stack skills for the four templates and opt-in process skills, extracted from Phase 0 dogfooding and `product-factory`, translated and made generic.
- `elyvan skills list | add | update | remove`, `elyvan new <spec|plan|framing|pr|…>`.
- Agent commands: `.claude/commands/`, `.github/prompts/`.
- `create` wizard offers the kit.

**Exit criteria:** a project generated with `standard` is immediately usable by the three agents; skills are installable through `npx skills add`.

### Phase 3 — `add` and tooling capabilities

- `elyvan add app | package` (`config`, `domain`, `api-client`, `ui`, `mobile-ui`).
- Capabilities: `database`, `docker`, `railway`, `ci`, `sentry`, `playwright`.
- `elyvan doctor`.

**Exit criteria:** each capability validated in E2E both through `create` and through `add` on an existing project, including `docker build` in CI.

### Phase 4 — Authentication

- **4.1 Better Auth spike** → ADR with a coverage matrix against the current model (tokens/refresh, revocation, web and Expo clients, MFA/step-up, `platformRole` vs tenant authority, memberships, profiles, permission codes).
- **4.2 Layers:** L1 `auth` → L2 `security` → L3 `tenancy` → L4 `permissions`, using the technology chosen by the spike.

**Exit criteria:** mandatory integration and authorization tests (no cross-tenant access).

### Phase 5 — Services, integrations and polish

- `email` (Resend + Mailpit in development), `storage` (S3 / R2 + MinIO in development).
- Integrations: `openrouter`, `telegram`, `github`.
- `elyvan ai sync`.

### Phase 6 — Findings from using the published CLI

- A generated `docs/development.md` (first run, services, scripts), kept up to date by `add`.
- `elyvan sync`: regenerate the engine-owned files after an upgrade of elyvan (ADR 0018).
- Email verification required at sign-in when `auth` has the `email` block (ADR 0016, amended).
- Sign-in clients for the API's auth layers: `web-auth` (Next.js) and `mobile-auth` (Expo)
  (ADR 0019).
- Production capabilities, in this order: `jobs` (ADR 0020), `audit`, `rate-limit`,
  `observability` (request ids), then two-factor in the sign-in clients.
- `audit`: an append-only audit log written in the transaction of each change (ADR 0021).
- Request ids and trusted proxies in the Fastify template, and the `rate-limit` block (ADR 0022).
- `docker-compose.prod.yml` for self-hosting, promised by discovery §2.6 (ADR 0023).
- Tenant invitations accepted from the web app, with links in the invitation emails (ADR 0019).

## 4. Cross-cutting

- **Version matrix:** a script detects new stable versions and opens a bump PR, merged only when E2E passes.
- **Releases:** Changesets, semver, automated publishing to GitHub Packages.
- **CI:** representative E2E subset on every PR; full matrix nightly.

## 5. Risks

| Risk | Mitigation |
|---|---|
| Combinatorial explosion of templates × capabilities | Additive principle, nightly full matrix, explicit `supports` per block |
| Churn in latest framework versions | Bumps only via E2E-validated PRs |
| Platform-neutral Expo problems | Checked at the start of Phase 1b; Android-first fallback |
| No device runtime for Expo in CI | Typecheck + `expo export`; runtime explicitly declared not validated |
| GitHub Packages authentication friction | Proven in Phase 0.4 and documented in the README |
| Better Auth does not cover the current model | Spike before implementation, with a predefined decision rule |
