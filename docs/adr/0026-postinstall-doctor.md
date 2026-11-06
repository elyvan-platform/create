# ADR 0026 — `elyvan doctor` after every install, when the CLI is available

- **Status:** Proposed
- **Date:** 2026-11-06

## Context

Drift between `elyvan.json`, the files and the toolchain is only noticed when someone runs
`elyvan doctor` by hand, which agents and teammates in consumer repositories rarely do. Generated
projects must stay independent of the CLI (AGENTS.md §4.1): they install, build and run without it,
and it is a private package.

## Decision

1. **Base script.** The base layer adds `"postinstall"` to the root `package.json`: a one-line
   Node command that runs `elyvan doctor` through `spawnSync`, with inherited output.
2. **Optional by construction.** When `elyvan` is not on the PATH (CI, Docker builds, teammates
   without the CLI) the spawn fails silently and the install is unaffected. Nothing in the project
   depends on the CLI; no dependency is added.
3. **Never blocks.** The command always exits 0, whatever `doctor` finds. It informs; it does not
   repair (`doctor` already never changes anything) and does not fail installs.
4. **Root only.** In a monorepo only the root script runs; apps and packages do not repeat it.
5. **Existing projects.** `elyvan doctor` reports the missing `postinstall` entry; add the script
   from a freshly generated project to opt in.

## Consequences

- Drift shows up on every `pnpm install`, including the install `create` and `add` run.
- A CLI older than the project can print noise (for example unknown skills); it still never fails.
- Using `pnpm exec elyvan` or a devDependency was rejected: it would require the CLI to be
  published where every consumer can install it, breaking independence.
