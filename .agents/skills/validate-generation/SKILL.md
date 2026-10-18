---
name: validate-generation
description: "Use when validating generated projects — running the E2E generation harness, choosing which variants to run, diagnosing a failing variant or writing the validation section of a final report."
---

> Status: Current
> Last reviewed: 2026-10-17
> Execution guide; does not redefine rules from `AGENTS.md`.

# Validate Generation

> The harness is `tests/e2e/run.ts`; variants are declared in `tests/e2e/variants.ts`.

## Choose the variants

| Change | Variants |
|---|---|
| Engine / CLI core | PR subset (at least one variant per template) |
| One template | All variants of that template (single app + monorepo, with its supported blocks) |
| One block | Every supported template, through `create` and `add` |
| `versions/` | Full matrix |

## Run

```bash
pnpm --version                  # must be versions/matrix.json runtime.pnpm, installed directly (LES-009)
pnpm build                      # the harness runs packages/cli/dist
pnpm e2e                        # PR subset
pnpm e2e --subset all           # full matrix
pnpm e2e --variant nextjs-single --keep   # one variant, keep its directory to inspect
```

## Steps per variant (what the harness runs)

1. Generate with the built CLI into a fresh directory under the OS temp folder (`git init` by the
   CLI, `--no-install`).
2. `pnpm install`, then stage everything in git as the baseline.
3. `pnpm check` → `pnpm typecheck` → `pnpm test` → `pnpm build`.
4. Tree unchanged: the pipeline must not modify or add any unignored file.
5. Runtime smoke for every server app: `pnpm start` on a free port, then `/health`, `/ready` and
   `/version` must answer 200 with the expected JSON. Expo (Phase 1b): `expo export`.

Steps after a failure are reported as `not run`, never as passed; the harness exits non-zero.
Failed variants keep their directory for inspection.

## Diagnosing failures

- Reproduce the failing variant alone (`--variant <id> --keep`) before changing anything.
- Monorepo tasks failing with `Exec format error` locally: check the pnpm on `PATH` (LES-009).
- Decide whether the problem is in the template/block, the engine or the version matrix.
- After three materially different failed approaches, stop and report (LES-004).

## Reporting

- Exact commands and results per variant.
- Validation level reached (V0–V5) and what blocked the next level.
- Variants not executed, with the concrete reason and residual risk.
