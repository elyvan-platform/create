---
name: validate-generation
description: "Use when validating generated projects — running the E2E generation harness, choosing which variants to run, diagnosing a failing variant or writing the validation section of a final report."
---

> Status: Current
> Last reviewed: 2026-10-17
> Execution guide; does not redefine rules from `AGENTS.md`.

# Validate Generation

> The harness lands in Phase 1a. Until then, validate manually following the same steps and
> update this skill with the real commands when the harness exists.

## Choose the variants

| Change | Variants |
|---|---|
| Engine / CLI core | PR subset (at least one variant per template) |
| One template | All variants of that template (single app + monorepo, with its supported blocks) |
| One block | Every supported template, through `create` and `add` |
| `versions/` | Full matrix |

## Steps per variant

1. Generate into a fresh temporary directory outside this repository.
2. `pnpm install`
3. `pnpm check`
4. `pnpm typecheck`
5. `pnpm test`
6. `pnpm build`
7. Runtime smoke: start servers and request `/health`; Expo: `expo export`.

## Diagnosing failures

- Reproduce the failing variant alone before changing anything.
- Decide whether the problem is in the template/block, the engine or the version matrix.
- After three materially different failed approaches, stop and report (LES-004).

## Reporting

- Exact commands and results per variant.
- Validation level reached (V0–V5) and what blocked the next level.
- Variants not executed, with the concrete reason and residual risk.
