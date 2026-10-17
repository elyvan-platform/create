# Implementation Progress

> Updated by the agent at the end of every phase (and when blocked).
> Plan: [`implementation-plan.md`](implementation-plan.md)

## Status

| Phase | Status | Last commit | Notes |
|---|---|---|---|
| 0.1 AI development docs | Done | `05af3ff` | AGENTS.md, adapters, instructions, skills, lessons, ADR 0001, templates |
| 0.2 Toolchain | Done | `5e9074b` | pnpm 12 workspace + catalog, Biome 2.5, TypeScript 7, Vitest 5, Node 24, CI |
| 0.3 Core ADRs | Done | (this commit) | ADRs 0002–0005, all `Proposed` |
| 0.4 CLI skeleton and distribution | Next | — | Publishing needs a GitHub Packages token — likely blocker |
| 1a Engine, Fastify, Next.js, monorepo | Pending | — | |
| 1b Astro and Expo | Pending | — | |
| 2 AI kit | Pending | — | |
| 3 `add` and tooling capabilities | Pending | — | |
| 4 Authentication | Pending | — | 4.1 spike outcome needs human decision |
| 5 Services, integrations and polish | Pending | — | |

Statuses: `Pending`, `Next`, `In progress`, `Done`, `Done (partial)`, `Blocked`.

## Current

- **Phase:** 0.4 CLI skeleton and distribution
- **Next step:** create `packages/cli` and `packages/create` with `elyvan info`, `elyvan list`
  and `--json`; set up Changesets and GitHub Packages publishing.

## Proposed ADRs awaiting human review

- [ADR 0002](../adr/0002-block-model.md) — block model, `block.json`, additive rules
- [ADR 0003](../adr/0003-elyvan-json-manifest.md) — `elyvan.json` manifest
- [ADR 0004](../adr/0004-version-matrix.md) — version matrix (catalogs in both shapes)
- [ADR 0005](../adr/0005-testing-strategy.md) — testing strategy

## Log

- 2026-10-17 — Discovery, plan and Phase 0.1 completed in a pairing session.
- 2026-10-18 — Phase 0.2: root workspace. Local Node is 22 by default; use `nvm use` (Node 24
  ships pnpm 12 globally). Corepack 0.34 cannot run pnpm 12, so CI uses `pnpm/action-setup`.
  Validation V0/V1 boundary: `check`, `typecheck`, `test`, `build` pass with no packages yet.
- 2026-10-18 — Phase 0.2 CI green on GitHub (run 39080082657). Phase 0.3: ADRs 0002–0005 written
  as `Proposed`.
