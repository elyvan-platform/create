# ADR 0027 — `elyvan init` bootstraps an existing repository

- **Status:** Proposed
- **Date:** 2026-11-06

## Context

`elyvan create` needs an empty directory and always generates an app; `elyvan ai init` and
`elyvan add` need an `elyvan.json` that does not exist yet. A repository that already exists but is
empty (or holds only `.git`, a README or a license) therefore has no way into the CLI, and agents
working in it have no rules, kit or documents that tell them to use it. See
[`docs/plan/init-command.md`](../plan/init-command.md).

## Decision

1. **Command.** `elyvan init` prepares the current repository (`--dir` to choose another) so that
   agents can use the CLI from then on. It takes `--shape single|monorepo`.
2. **Monorepo.** A workspace with zero apps (`apps: []` in `elyvan.json`); apps, packages and blocks
   are added later with `elyvan add`.
3. **Single.** The repository root is the app, so a template is required (`--template`); `init` is
   then `create` applied to an existing repository. A single project without an app is refused,
   because `add app` exists only in monorepos.
4. **Contents.** What the shape needs as a base (root `package.json` with the `postinstall` doctor
   hook of ADR 0026, Biome, `.nvmrc`, `.gitignore`, TypeScript base; workspace and Turborepo for
   monorepos) and always the AI-agent support: `AGENTS.md`, adapters, area instructions,
   `lessons.md`, base skills including `elyvan-cli`, `docs/plans/`, `docs/adr/README.md` and
   `docs/development.md`. The AI level is `standard` unless `--ai` says otherwise.
5. **Additive and safe.** Existing files are never overwritten or edited. If any planned path
   exists the command lists the conflicts, writes nothing and exits with an error. A `.git`
   directory is ignored. An existing `elyvan.json` makes `init` refuse and point to `elyvan sync`
   and `elyvan ai sync`. An existing root `package.json` is a conflict.
6. **No install, no git.** `init` does not run `pnpm install` and does not run `git init`; it prints
   the next commands.
7. **CLI stays global.** No dependency on the CLI is added to the repository (ADR 0026).

## Consequences

- An empty repository becomes a project in one command; an agent continues with `elyvan add app`.
- Adopting a repository that already has apps or a `package.json` is out of scope; it needs its own
  ADR (Phase 6 of the plan).
- The `postinstall` hook and the kit are present from the first commit, so `doctor` runs from the
  first `pnpm install`.
- A zero-app monorepo must be checked against every command (`add`, `doctor`, `sync`, `ai sync`).
