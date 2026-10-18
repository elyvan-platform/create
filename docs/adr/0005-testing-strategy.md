# ADR 0005 — Testing strategy

- **Status:** Proposed
- **Date:** 2026-10-18

## Context

The CLI's real output is a working project. Unit tests on the engine do not prove that a generated
project installs, type-checks, builds and runs (LES-003). The matrix of templates × shapes ×
blocks grows quickly (plan §5), so CI must balance coverage and time.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| A. Unit + snapshot in Vitest, plus a Node E2E harness that generates and runs real projects | Covers the real result; snapshots catch unintended output changes cheaply | E2E is slow and needs network for installs |
| B. Unit + snapshot only | Fast | Never proves the project works |
| C. E2E only | Proves the result | Slow feedback; hard to diagnose engine bugs |

## Decision

Option A.

| Layer | Where | Runs |
|---|---|---|
| Unit | `packages/cli/src/**/*.test.ts` (Vitest) | Every push (`pnpm test`) |
| Snapshot | `packages/cli` (Vitest): generated file list + key files per variant, written to a temp dir, no install | Every push |
| Repository guards | Vitest: manifests valid, no versions outside `versions/`, no `@elyvan*` in generated output | Every push |
| E2E generation | `tests/e2e/` harness (TypeScript run by Node 24) | PR subset on every push; full matrix nightly and on `versions/` changes |

E2E harness:

- Variants are declared in one list (template, shape, blocks, and whether the variant belongs to
  the PR subset). The PR subset includes at least one variant per template.
- Each variant uses the locally built CLI with non-interactive flags, generates into a fresh
  directory under the OS temp folder (never inside this repository) and runs
  `pnpm install` → `check` → `typecheck` → `test` → `build` → runtime smoke.
- Runtime smoke: servers start on a free port and must answer `/health`, `/ready` and `/version`;
  Expo runs `expo export`; device runtime is declared not validated.
- Each step's command, exit code, duration and log tail are reported; the harness exits non-zero
  if any variant fails and never marks a skipped step as passed.
- Snapshots change only through an explicit update command, reviewed in the pull request.

V5 (registry install) is verified by the `release` skill after publishing, not by the harness.

## Consequences

- Positive: every claim of "done" maps to an executed level (V1–V4); engine regressions surface
  in snapshots before E2E.
- Negative: E2E needs registry network access and minutes per variant; the nightly matrix is the
  only full coverage.
- Follow-ups: harness implementation and CI jobs in Phase 1a; nightly workflow once there is more
  than one template.
