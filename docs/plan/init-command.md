# Plan — `elyvan init` (bootstrap of an empty or near-empty repository)

- **Date:** 2026-11-06
- **Status:** Draft
- **Resume prompt:** ask
- **Next step:** Human review of the open decisions below, then Phase 1 (ADR 0027).
- **Spec:** none (decisions recorded here and in ADR 0027)

## Problem

A repository that already exists but has no apps yet (often just `.git`, a README, a license) cannot
be set up today:

- `elyvan create` refuses any non-empty directory, even one holding only `.git`
  (`ensureEmptyDirectory`, `packages/cli/src/engine/apply.ts`) and always generates an app.
- `elyvan ai init` needs a valid `elyvan.json` (`readProjectManifest`), so it cannot be the first step.
- `elyvan add app` needs the manifest too.

Goal: one command that puts in the repo everything an agent needs to then use the CLI: the manifest,
workspace and tooling base, AI kit, supporting docs, the CLI-first rules — with **no app required**.
After it, an agent runs `elyvan add app <name> --template <id>` and the rest of the CLI.
The CLI stays a global binary (decided); no dependency on it is added to the repo (ADR 0026).

## Approach

`elyvan init` creates a **monorepo with zero apps** (valid today: `apps` has no minimum in
`projectManifestSchema`). Apps, packages and blocks then come only from `elyvan add`.

Written, all additive (existing files are never overwritten or edited; conflicts are listed):

- `elyvan.json` (shape `monorepo`, `apps: []`, `ai` section).
- Base layer and monorepo shape: root `package.json` (with the `postinstall` doctor hook),
  `pnpm-workspace.yaml` catalog, `turbo.json`, `biome.json`, `.nvmrc`, `.gitignore`, `tsconfig` base.
- AI kit at the chosen level (`standard` default): `AGENTS.md`, adapters, area instructions,
  `lessons.md`, base skills (`project-conventions`, `monorepo`, `elyvan-cli`).
- Supporting docs: `docs/plans/` (with the plan header convention), `docs/adr/` README,
  `docs/development.md` explaining how to add the first app, and a `README.md` only when absent.

Defaults chosen (change in review): monorepo shape; `--ai standard`; scope `@<name>`; git is not
initialised (the repo already exists); dependencies are installed only when there is something to
install.

Existing, populated repositories (apps already there) are **not** adopted in this plan; see Phase 6.

## Phase status

| Phase | Status | Commit | Notes |
|---|---|---|---|
| 1 — ADR 0027 and decisions | Next | — | Semantics of `init`, conflict policy, zero-app monorepo |
| 2 — Engine: plan an init | Pending | — | Reuse `planProject`; zero apps; skip-and-list conflicts |
| 3 — Command `elyvan init` | Pending | — | Flags, `--dry-run`, `--json`, non-empty directory rules |
| 4 — Zero-app project works end to end | Pending | — | `add app`, `add package`, `doctor`, `sync`, `ai sync` on `apps: []` |
| 5 — E2E harness and docs | Pending | — | Variant `init-empty` → `add app`; README, `elyvan-cli` skill, AGENTS, changeset |
| 6 — Adopt a populated repository | Pending | — | Optional; separate ADR; only if wanted after Phase 5 |

Statuses: `Pending`, `Next`, `In progress`, `Done`, `Blocked`. `Done` only when every exit criterion
is validated.

## Phases

### Phase 1 — ADR 0027 and decisions

- Work: write ADR 0027 (`Proposed`): purpose of `init`; why a zero-app monorepo; conflict policy;
  relation to `create` and `ai init`; no CLI dependency in the repo.
- Exit criteria:
  - [ ] Open decisions below answered by a human and recorded in the ADR.
  - [ ] ADR listed in `docs/adr/README.md`.
- Validation: `pnpm check`.

### Phase 2 — Engine: plan an init

- Work: a planner that builds the file list from the base layer, the monorepo shape and the AI kit
  with `apps: []`; compares it with the directory and returns `create` and `conflicts`. Guard against
  generating files that assume an app (CI, docker, env index) until an app exists.
- Exit criteria:
  - [ ] Planner unit tests: empty directory, directory with `.git`/README/LICENSE, directory with
        conflicting files (nothing planned over them), idempotent re-run reports nothing to do.
  - [ ] Snapshot of the generated key files.
- Validation: `pnpm -C packages/cli vitest run`, `pnpm check`, `pnpm typecheck`.

### Phase 3 — Command `elyvan init`

- Work: `elyvan init [--name] [--scope] [--ai none|standard|full] [--agent …] [--dir] [--no-install]
  [--dry-run] [-y]`; allowed in a non-empty directory when no planned path exists (a `.git`
  directory is ignored); name defaults to the directory name; refuses when `elyvan.json` exists and
  points to `elyvan sync` / `ai sync`. Final message lists next commands (`elyvan add app …`).
- Exit criteria:
  - [ ] `--dry-run` prints the plan and writes nothing; `--json` output documented.
  - [ ] Conflicts are listed with the hint to move or remove them; nothing is partially written.
  - [ ] `elyvan --help` and `elyvan init --help` describe the command.
- Validation: CLI tests, manual run in an empty and a README-only directory.

### Phase 4 — A zero-app project works end to end

- Work: verify and fix every command against `apps: []`: `add app`, `add package`, `doctor`, `sync`,
  `ai sync`, `skills`, `new`. `doctor` must not report the missing apps as drift.
- Exit criteria:
  - [ ] `init` → `add app api --template fastify` → `add database --app api` produces a project that
        passes `pnpm check`, `typecheck`, `test`, `build`.
  - [ ] `doctor` reports 0 errors at each step.
- Validation: the sequence above in a scratch directory; CLI tests.

### Phase 5 — E2E harness and docs

- Work: add the variant to the harness (`validate-generation` skill); update README, the
  `elyvan-cli` skill (new row: "Bootstrap an empty repository"), generated and repository
  `AGENTS.md` (agent rules stay mirrored, §6), `docs/development.md`, and add a changeset.
- Exit criteria:
  - [ ] Variant `init-empty` passes locally and in the PR subset in CI.
  - [ ] Skill and READMEs mention `init` as the first step for an existing empty repo.
- Validation: E2E harness, `pnpm check`, `pnpm test`.

### Phase 6 — Adopt a populated repository (optional)

- Work: `init --adopt` detecting existing apps/packages and recording them in `elyvan.json` without
  touching code. Needs its own ADR: detection rules, what `doctor`/`sync` may assume for foreign
  files.
- Exit criteria:
  - [ ] Decision to do it, taken after Phase 5.
- Validation: to be defined by that ADR.

## Open decisions

1. **Shape default.** Zero-app monorepo (recommended: single needs an app, and `add app` works only
   in monorepos) vs. asking the user.
2. **Name.** `init` as the command name, or `elyvan bootstrap`. Recommended: `init`.
3. **Docs set.** The list above (plans, ADR README, development guide). Anything to add or drop?
4. **Existing README / `.gitignore` / `package.json`.** Recommended: never overwrite; a root
   `package.json` that already exists is a conflict (reported, `init` stops) until Phase 6.
5. **Install.** Run `pnpm install` after `init`, or leave it to the user when there is no app.

## Risks

- Files assuming an app (CI, Docker, env index) generated without one — Phase 2 guard and tests.
- A zero-app monorepo exposing code paths never exercised — Phase 4 covers each command.
- Drift between this repository's agent rules and the generated ones — mirrored per `AGENTS.md` §6.

## Out of scope

- Installing the CLI into the repo (stays global; ADR 0026).
- Single-app shape for `init`; adoption of populated repositories (Phase 6, optional).

## Log

- 2026-11-06 — Plan drafted after the question "is there a bootstrap/init command?". Nothing
  implemented. Branch stacked on `docs/cli-first-and-branch-from-main` (PR #25), whose rules and
  `elyvan-cli` skill this work extends.
