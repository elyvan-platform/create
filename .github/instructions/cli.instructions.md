---
description: "Use when working on the CLI engine or commands in packages/cli and packages/create."
applyTo: "packages/**"
---

> Status: Current
> Last reviewed: 2026-10-17

# CLI Engine and Commands

## Packages

- `packages/cli` (`@elyvan-platform/cli`) owns the `elyvan` bin, the engine and every command.
- `packages/create` (`@elyvan-platform/create`) is a thin wrapper that delegates to the CLI's
  `create` command. It contains no logic of its own.
- Do not split the engine into further packages without an ADR.

## Command design

- Command surface: `create`, `init`, `add`, `sync`, `ai init|sync`, `skills list|add|update|remove`, `new`,
  `doctor`, `info`, `list`. New commands require a plan update.
- Every command works both interactively and non-interactively: all prompts have an equivalent
  flag, and `--yes` accepts defaults.
- Every command supports `--json`: machine-readable output on stdout, human output and progress
  on stderr.
- Exit codes: `0` success, non-zero on any failure. Never exit `0` after a partial failure.

## Engine rules

- Writes to the target project are planned first, then applied. On failure, report exactly what
  was and was not written; never leave a half-generated project silently.
- File writes never overwrite user files without an explicit flag or confirmation.
- Structured edits are limited to JSON/YAML (`package.json`, `pnpm-workspace.yaml`,
  `turbo.json`, `tsconfig*.json`, compose and CI files). No code-modifying codemods without an ADR.
- The `elyvan.json` manifest is the source of truth about what a project contains; every
  command that changes a project updates it.
- Dependency versions are resolved from `versions/`, never hardcoded.

## Errors and output

- Errors state what failed, why, and what the user can do next.
- Never swallow an error into an empty or neutral result (see LES-006 in `lessons.md`).
- Keep human output concise; detailed diagnostics go behind `--verbose`.
