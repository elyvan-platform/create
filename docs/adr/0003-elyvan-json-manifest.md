# ADR 0003 — `elyvan.json` project manifest

- **Status:** Proposed
- **Date:** 2026-10-18

## Context

`elyvan add`, `elyvan doctor`, `elyvan ai sync` and the engine-owned index files need to know what
a project contains (shape, apps, packages, blocks, AI kit). Inferring this from the file tree is
fragile. The manifest must not make the generated project depend on the CLI: the project builds and
runs without it.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| A. `elyvan.json` at the project root, written by every command | Explicit, diffable, easy to validate | Can drift if the user edits files by hand |
| B. Field inside the root `package.json` | One file fewer | Mixes concerns; awkward for a monorepo root |
| C. Infer from the file tree | No extra file | Ambiguous; breaks on user refactors |

## Decision

Option A. `elyvan.json` (schema version 1) records **what was applied**, not file contents:

```jsonc
{
  "schemaVersion": 1,
  "name": "acme",                  // project name (kebab-case)
  "shape": "monorepo",             // "single" | "monorepo"
  "scope": "@acme",                // internal package scope (monorepo only)
  "generator": { "cli": "0.1.0" }, // CLI version that last changed the project
  "apps": [
    { "name": "api", "template": "fastify", "path": "apps/api" }
  ],
  "packages": [
    { "name": "config", "block": "config", "path": "packages/config" }
  ],
  "blocks": [
    { "id": "vitest", "target": "app", "app": "api" }
  ],
  "ai": null                       // filled by Phase 2 (`elyvan ai init`)
}
```

- In a single app, `apps` has exactly one entry with `path: "."` and `packages` is empty.
- Validated with Zod (strict) on every read. A newer `schemaVersion` than the CLI supports is an
  error asking the user to update the CLI; an older one is migrated in memory and written back
  only by a command that changes the project.
- Every command that changes the project updates the manifest in the same plan as the files.
- No file hashes in v1: `elyvan upgrade` is deferred (discovery §4). Adding hashes later is a
  schema change with its own ADR.
- `elyvan doctor` (Phase 3) reports drift between the manifest and the tree; it never repairs
  silently.

## Consequences

- Positive: commands work from an explicit source of truth; the manifest is readable and
  reviewable in pull requests.
- Negative: hand edits to the tree can make the manifest stale; `doctor` is the mitigation.
- Follow-ups: publish a JSON Schema for editor completion; define the `ai` section in Phase 2.
