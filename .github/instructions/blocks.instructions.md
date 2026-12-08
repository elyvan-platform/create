---
description: "Use when creating or changing packages, capabilities or integrations in blocks/ and their block.json manifests."
applyTo: "blocks/**"
---

> Status: Current
> Last reviewed: 2026-10-17

# Blocks

## Kinds

| Kind | Examples |
|---|---|
| Packages | `config`, `domain`, `api-client`, `ui`, `mobile-ui` |
| Tooling capabilities | `vitest`, `playwright`, `database`, `docker`, `railway`, `cloudflare`, `ci`, `sentry`, `jobs`, `rate-limit` |
| Service capabilities | `email`, `storage` |
| Integrations | `openrouter`, `telegram`, `github` |
| Auth (Better Auth, ADR 0015) | `auth`, `security`, `tenancy`, `permissions`, `audit` (ADR 0021), `mcp` (ADR 0029) |
| Auth clients (ADR 0019) | `web-auth` (Next.js), `mobile-auth` (Expo) |
| Client data (ADR 0030) | `query`, `forms` |

## `block.json`

Every block declares: supported templates and shapes, required blocks, files, npm dependencies
(as version-matrix references), environment variables, compose services, CI steps and related
skills. The schema is defined by ADR; changing it requires a new ADR.

## Rules

- Additive by construction: a block adds files and declares contributions; it does not edit
  existing source code.
- A block works both at creation time (`create`) and on an existing project (`add`).
- Code is copied into the project; generated projects never depend on this repository.
- Declare `supports` explicitly; never assume a block works on a template it was not tested on.
  List `worker` only for blocks without public routes (ADR 0031).
- Do not port Elyvan product domains, licensing, entitlements or impersonation.
- `database`: migrations exist only through the drizzle-kit flow (see LES-008). Blocks with tables
  add a file to `src/db/schema/` and declare `"afterInstall": ["db:generate"]`.
- Dev services (PostgreSQL, Mailpit, RustFS) are declared as compose contributions, not
  hand-written per project. Give each one a `description`.
- Describe every script in `scriptDescriptions`. List one-time steps a developer runs before the
  first `pnpm dev` (migrate, create a bucket) in `setup`. They end up in the generated
  `docs/development.md` (ADR 0018).
- Wiring between two blocks goes in `with/<other-block>/` (files applied only when both are
  present, ADR 0016), never in conditional code.

## Definition of done

E2E generation passes for every supported template, both through `create` and through `add`.
