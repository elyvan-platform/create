---
description: "Use when writing or reviewing TypeScript in this repository or in templates and blocks."
applyTo: "**/*.ts,**/*.tsx"
---

> Status: Current
> Last reviewed: 2026-10-17

# TypeScript Standards

## Compiler

- `strict: true`, `noUncheckedIndexedAccess: true`, `verbatimModuleSyntax: true`.
- ESM only. Target the Node 24 LTS baseline for the CLI.

## Types

- Never use `any`; use `unknown` with type guards.
- Avoid `as` casts; prefer type guards, discriminated unions and `satisfies`.
- No `enum`; use `const` objects with `as const`.
- Validate all external input (flags, files, manifests, `block.json`, env) with Zod at the boundary.

## Code

- `const` by default; never `var`.
- Explicit return types on exported functions.
- Named exports; no default exports except where a framework requires them.
- `import type` for type-only imports.
- Files in `kebab-case.ts`.
- Never swallow errors in an empty `catch`; throw typed errors or return explicit results.
- Prefer `node:` built-ins and few dependencies in the CLI; every new CLI dependency is justified.

## Formatting and linting

Biome only (tabs, line width 100, double quotes, semicolons, trailing commas). Never ESLint or
Prettier.
