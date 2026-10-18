# ADR 0008 — CLI runtime dependencies: Zod, no prompt library

- **Status:** Proposed
- **Date:** 2026-10-18

## Context

ADR 0006 shipped the CLI with no runtime dependencies. Phase 1a needs to validate external input
(flags, `template.json`, `block.json`, `versions/matrix.json`, `elyvan.json`), which the
TypeScript rules and ADR 0002 require to happen with Zod, and an interactive wizard. Every runtime
dependency is installed by every user and is a supply-chain surface (AGENTS.md §6).

## Options considered

| Option | Pros | Cons |
|---|---|---|
| A. Zod for validation; prompts on `node:readline/promises` | One small, already-mandated dependency; prompts have no dependency | Plain line-based prompts (no arrow-key selection) |
| B. Zod + a prompt library (`@clack/prompts`, `inquirer`) | Richer terminal UX | Second dependency; TTY edge cases to track |
| C. Hand-written validation, no dependencies | Zero dependencies | Contradicts the TypeScript rules and ADR 0002; error messages and strictness re-implemented |

## Decision

Option A. `zod` becomes the CLI's only runtime dependency, versioned in the root
`pnpm-workspace.yaml` catalog (this repository's own versions; generated projects keep using
`versions/`). Prompts are numbered choices and `y/n` questions written to stderr, so stdout stays
reserved for `--json` output.

## Consequences

- Positive: strict schemas with readable errors for every manifest; no extra dependency for the
  wizard; the wizard is trivially scripted in tests through the `Prompter` interface.
- Negative: the wizard is less polished than a dedicated prompt library.
- Follow-ups: revisit a prompt library only if user feedback asks for it, with a new ADR.
