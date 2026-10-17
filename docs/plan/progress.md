# Implementation Progress

> Updated by the agent at the end of every phase (and when blocked).
> Plan: [`implementation-plan.md`](implementation-plan.md)

## Status

| Phase | Status | Last commit | Notes |
|---|---|---|---|
| 0.1 AI development docs | Done | `05af3ff` | AGENTS.md, adapters, instructions, skills, lessons, ADR 0001, templates |
| 0.2 Toolchain | Done | (this commit) | pnpm 12 workspace + catalog, Biome 2.5, TypeScript 7, Vitest 5, Node 24, CI |
| 0.3 Core ADRs | Next | — | |
| 0.4 CLI skeleton and distribution | Pending | — | Publishing needs a GitHub Packages token — likely blocker |
| 1a Engine, Fastify, Next.js, monorepo | Pending | — | |
| 1b Astro and Expo | Pending | — | |
| 2 AI kit | Pending | — | |
| 3 `add` and tooling capabilities | Pending | — | |
| 4 Authentication | Pending | — | 4.1 spike outcome needs human decision |
| 5 Services, integrations and polish | Pending | — | |

Statuses: `Pending`, `Next`, `In progress`, `Done`, `Done (partial)`, `Blocked`.

## Current

- **Phase:** 0.3 Core ADRs
- **Next step:** write ADRs for the block model / `block.json`, `elyvan.json`, the version
  matrix and the testing strategy.

## Proposed ADRs awaiting human review

- (none)

## Log

- 2026-10-17 — Discovery, plan and Phase 0.1 completed in a pairing session.
- 2026-10-18 — Phase 0.2: root workspace. Local Node is 22 by default; use `nvm use` (Node 24
  ships pnpm 12 globally). Corepack 0.34 cannot run pnpm 12, so CI uses `pnpm/action-setup`.
  Validation V0/V1 boundary: `check`, `typecheck`, `test`, `build` pass with no packages yet.
