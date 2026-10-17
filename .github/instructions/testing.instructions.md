---
description: "Use when writing tests, running validation, working on the E2E generation harness or reporting validation results."
applyTo: "**/*.test.ts,tests/**"
---

> Status: Current
> Last reviewed: 2026-10-17

# Testing and Validation

## Layers

| Layer | Tool | Covers |
|---|---|---|
| Unit | Vitest | Engine helpers, manifest handling, block resolution, prompts/flags mapping |
| Snapshot | Vitest | Generated file tree and key file contents per variant |
| E2E generation | `tests/e2e` harness | Real generation → install → check → typecheck → test → build → runtime smoke |

## E2E generation

- Each variant is generated into a fresh temporary directory outside this repository.
- Steps: generate → `pnpm install` → `check` → `typecheck` → `test` → `build` → runtime smoke.
- Runtime smoke: servers start and answer `/health`; Expo runs `expo export`.
- CI runs a representative subset on every pull request and the full matrix nightly.
- Changes to `versions/` always run the full matrix.

## Validation levels

Every final report states the highest level reached and what blocked the next one.

| Level | Meaning |
|---|---|
| V0 | Nothing executed (docs review only) |
| V1 | Unit and snapshot tests pass |
| V2 | Project generated and dependencies installed |
| V3 | Generated project passes check, typecheck, test and build |
| V4 | Runtime smoke passes (`/health`, `expo export`) |
| V5 | Published package installed from the registry in a clean environment and generation repeated |

Example: `Validation reached: V3 (nextjs single app); V4 blocked — no port available in sandbox`.

## Rules

- Never declare tests green without running them; report real output.
- Validating one variant does not validate the others (see LES-002).
- Expo without a device is explicitly "runtime not validated".
- Never skip, disable or weaken a test to get CI green.
- A test suite that skips when a dependency (database, Docker) is missing is not coverage;
  report it as not executed.
