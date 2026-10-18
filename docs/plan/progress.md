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
| 2 AI kit | In progress | — | Catalogue content written; engine/commands not started |
| 3 `add` and tooling capabilities | Pending | — | |
| 4 Authentication | Pending | — | 4.1 spike outcome needs human decision |
| 5 Services, integrations and polish | Pending | — | |

Statuses: `Pending`, `Next`, `In progress`, `Done`, `Done (partial)`, `Blocked`.

## Current

- **Phase:** 2 AI kit — **In progress** (checkpoint, not validated)
- **Done so far:** `ai-kit/` content — `kit.json`, 13 skills (7 stack, 6 process), 6 prompts
  (single source: instructions above `<!-- template -->`, document below), standard governance
  templates (`AGENTS.md`, `CLAUDE.md` importing `@AGENTS.md`, Copilot adapter, `lessons.md`) and
  per-area instruction templates. Not wired into the CLI; not validated.
- **Next step:** full governance files (journal, `docs/changes` + validator script and
  `changes:check`, `docs/products/_template` with approval, readiness gates); ADR 0010 (`ai`
  section of `elyvan.json`, `skills` in template manifests, symlink `.claude/skills`, prompt
  format); engine `planAiKit` + symlink support + script edits on existing files; commands
  `ai init`, `skills list|add|update|remove`, `new`; `create --ai` (default `standard`); tests,
  snapshots, E2E (incl. a `--ai full` variant) and `npx skills add ./ai-kit --list` check;
  changeset and docs. Confirmed formats: Claude Code reads `AGENTS.md` only without a
  `CLAUDE.md` (so `CLAUDE.md` imports `@AGENTS.md`); `.claude/commands` still works
  (`description`, `argument-hint`, `$ARGUMENTS`); Copilot prompt files use `description`,
  `argument-hint`, `agent`; Codex and Copilot read `.agents/skills`, Claude Code
  `.claude/skills`. Follow-up for a human: this repository's own `CLAUDE.md` links to
  `AGENTS.md` but does not import it.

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
