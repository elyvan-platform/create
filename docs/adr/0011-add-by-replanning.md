# ADR 0011 — `elyvan add` by replanning and applying the difference

- **Status:** Proposed
- **Date:** 2026-10-19

## Context

ADR 0002 requires `add` to take the same path as `create` and to stay additive: files are created,
structured edits are limited to JSON/YAML, and user code is never modified. The project on disk may
have diverged from what was generated (hand edits, newer CLI versions).

## Options considered

| Option | Pros | Cons |
|---|---|---|
| A. Replan the project from `elyvan.json` with and without the addition; apply the difference | One planner for `create` and `add`; the result equals a fresh `create` with the same choices | Files that would change but are not structured (e.g. `AGENTS.md`) need a policy |
| B. A separate incremental planner per contribution type | Fine-grained | Duplicates the planner; `create` and `add` can drift |

## Decision

Option A.

1. `specFromManifest()` rebuilds the specification from `elyvan.json`, including blocks applied to
   one app only (new `blocks` field of an app in the specification, `add <block> --app <name>`).
2. Both specifications are planned with the current CLI. For each file of the new plan:
   - absent from the old plan → **created**; an existing file at that path aborts everything;
   - `package.json` → the scripts and dependencies the addition introduces are added to the file
     on disk; an entry changed by hand (differs from both plans) is a conflict;
   - `pnpm-workspace.yaml` → missing catalog entries are added, keeping the block sorted;
   - `src/env/index.ts` (engine-owned) → rewritten;
   - `.env.example` → regenerated after install with the app's `pnpm env:example` (the schema is
     the source, ADR 0007);
   - `elyvan.json` → rewritten with the new manifest;
   - anything else (e.g. `AGENTS.md`, README) → **not edited**, listed for review.
3. Nothing is written until the whole difference has been computed without conflicts.
4. Subcommands: `add app <name> --template <id>` (monorepos), `add package <id>`,
   `add <capability> [--app <name>]`; `--dry-run`, `--json`, `--no-install`.

## Consequences

- Positive: a block works the same through `create` and `add` by construction; E2E covers both.
- Negative: `add` regenerates the old plan with the current CLI, so files that changed between CLI
  versions show up as "not edited"; the review list can include harmless differences.
- Follow-ups: `elyvan doctor` reports drift between the manifest and the tree.
