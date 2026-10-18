# Elyvan CLI — Discovery Decisions

> Status: Approved (discovery) — input for the implementation plan
> Date: 2026-10-17
> Reference source: `luso-ai/product-factory` (read-only; never modified)

## 1. Goal

Provide a CLI that centralises and simplifies recurring Elyvan work:

1. create TypeScript projects (single app or monorepo) using the technologies already proven in `product-factory`;
2. evolve existing projects (add apps, packages and capabilities);
3. distribute and maintain AI development tooling (agent instructions, skills, prompts, document templates).

## 2. Decisions

### 2.1 Distribution and scope

| Topic | Decision |
|---|---|
| Visibility | Private |
| Registry | GitHub Packages, scope `@elyvan-platform` (code kept name-agnostic to allow a future public `create-elyvan`) |
| License | Proprietary (`UNLICENSED`) until a public release is decided |
| Language | English for code, templates, skills and generated docs |
| Package manager | pnpm only |
| Node | Node 24 LTS minimum |
| Dependency versions | Latest stable, pinned per CLI release in a single version matrix, validated in CI |
| Generated projects | Never depend on private packages or on this repository; reusable code is **copied** into the project (shadcn-style), not installed |
| `product-factory` | Read-only reference; patterns are extracted manually and reviewed |

### 2.2 Templates and project shapes

- App templates: **Next.js, Astro, Fastify, Expo (React Native)** — the stacks already used in `product-factory`.
- **Vite + React is out of scope** (no validated experience in `product-factory`).
- Project shapes: single app, or monorepo with pnpm workspaces + Turborepo + **pnpm catalogs** (one declaration per dependency version).
- Reference full-stack architecture: Fastify as the central API, with Next.js, Astro and Expo as clients. A "Next.js only" preset is deferred.
- Expo templates aim to be platform-neutral (iOS + Android); fall back to Android-first only if neutral setup causes real problems.
- Internal package scope in generated monorepos: `@<project-name>/*` (defined by the user, not fixed).

### 2.3 Defaults vs opt-in

- **Always included (base layer):** TypeScript strict, Biome (Elyvan config), uniform scripts (`dev`, `build`, `check`, `typecheck`, `test`), `.editorconfig`, `.nvmrc` / `engines`, `.gitignore`, README, `elyvan.json` manifest.
- **Everything else is opt-in**, at creation time or later via `elyvan add` (Vitest, CI, Docker, Railway, Sentry, Playwright, database, …).

### 2.4 Shared operational contract (all generated apps)

- Environment validated with Zod; `.env.example` generated from the schema.
- `/health`, `/ready` and `/version` endpoints on every service.
- Identical script names across apps so Docker, CI and Railway configuration stays generic.

### 2.5 Building blocks (copied into projects)

| Kind | Blocks |
|---|---|
| Packages | `config`, `domain` (Zod, React Native-safe), `api-client`, `ui` (web, shadcn/Radix), `mobile-ui` |
| Tooling capabilities | `vitest`, `playwright`, `database` (PostgreSQL + Drizzle + drizzle-kit), `docker`, `railway`, `ci` (GitHub Actions), `sentry` |
| Service capabilities | `email` (Resend), `storage` (S3 / R2) |
| Integrations | `openrouter`, `telegram`, `github` |
| Auth (phase 2, after spike) | L1 `auth` → L2 `security` (MFA, step-up) → L3 `tenancy` → L4 `permissions` |

Excluded from extraction: Elyvan product domains, licensing, product entitlements, impersonation.

### 2.6 Deployment

- **Docker is the single source of truth**: multi-stage Dockerfile per app type (`turbo prune` / `pnpm deploy` in monorepos), `docker-compose.yml` for development (PostgreSQL, Mailpit, MinIO as needed) and `docker-compose.prod.yml` for self-hosting.
- **Railway** config-as-code built on top of the same Dockerfiles (one artifact, two targets), reusing the typed `.railway/` pattern from `product-factory`.

### 2.7 Authentication

- No new template uses `next-auth` (Auth.js is maintained by the Better Auth team since 2025-09 and Better Auth is recommended for new projects).
- **Spike: Better Auth** against the current `product-factory` model (Fastify as authority, access JWT + rotating refresh tokens, revocation, web and Expo clients, MFA, step-up, `platformRole` separated from tenant authority, memberships, profiles and permission codes).
- Decision rule: if Better Auth covers everything we have without losses, adopt it; otherwise extract our own model.

### 2.8 AI development kit

- **Format:** open Agent Skills (`SKILL.md`). Canonical location `.agents/skills/`, linked or copied to where each agent reads.
- **Target agents:** Claude Code, Codex, GitHub Copilot.
- **Catalogue:** lives in this repository, versioned and tested with the CLI; also installable through `npx skills add` for compatibility.
- **Skill tiers:** stack skills (auto-installed per template), process skills (opt-in: framing, spec, plan, technical review, readiness), Elyvan platform skills (`elyvan-*`, not ported).
- **Prompts** come from one source and produce two outputs: document templates (`elyvan new <spec|plan|framing|pr|…>`) and agent commands (`.claude/commands/`, `.github/prompts/*.prompt.md`).
- All content translated to English and made generic.
- **Governance levels:**

| Level | Contents |
|---|---|
| `none` | — |
| `standard` (default) | `AGENTS.md` + thin adapters, per-area instructions, stack skills, `lessons.md` |
| `full` | + journal, change reports + validator, `docs/products/<slug>` with approval, readiness gates |

### 2.9 Command surface

```bash
pnpm create @elyvan-platform        # alias of `elyvan create`
elyvan create
elyvan add <app|package|capability>  # in v1, driven by the elyvan.json manifest
elyvan ai init | sync
elyvan skills list | add | update | remove
elyvan new <spec|plan|framing|pr|...>
elyvan doctor | info | list
```

All commands support non-interactive flags, `--yes` and `--json` output (for CI and agents).

## 3. Known drift in `product-factory` (not carried into templates)

- Zod 3.25 (mobile apps) vs 4.3 (rest).
- Vitest 3 vs 4 (`api`, `db`, `storage`).
- TypeScript 5.8 (mobile, some packages) vs 6.0 (rest).
- Expo SDK mismatches (`expo-camera` 16, `@expo/config-plugins` 56 on an Expo 55 base).
- No Docker setup exists today; it is designed from scratch.

## 4. Deferred

- "Next.js only" full-stack preset.
- Public npm release.
- `elyvan upgrade`.
- Package managers other than pnpm.
