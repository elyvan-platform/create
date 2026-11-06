# Plan — `elyvan init` (bootstrap of an empty or near-empty repository)

- **Date:** 2026-11-06
- **Status:** Done
- **Resume prompt:** ask
- **Next step:** none; Phase 6 (adopting a populated repository) is optional and needs its own decision.
- **Spec:** none (decisions recorded here and in [ADR 0027](../adr/0027-init-command.md))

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

`elyvan init` receives the shape (`--shape single|monorepo`, asked when omitted in a terminal):

- **monorepo:** a workspace with **zero apps** (valid today: `apps` has no minimum in
  `projectManifestSchema`). Apps, packages and blocks then come only from `elyvan add`.
- **single:** the repository root is the app, so the template is required (`--template <id>`, asked
  when omitted); it is `create` applied to the current repository. `add app` does not exist in
  single projects, so a single repo with no app would be a dead end.

Written, all additive (existing files are never overwritten or edited; conflicts are listed):

- `elyvan.json` (chosen shape, `ai` section; `apps: []` for a monorepo).
- **Everything the shape needs as a base.** Both: root `package.json` (with the `postinstall`
  doctor hook), `biome.json`, `.nvmrc`, `.gitignore`, `tsconfig` base. Monorepo adds
  `pnpm-workspace.yaml` (catalog) and `turbo.json`. Single adds the files of its app template.
- **Always the AI-agent support**, whatever the shape: `AGENTS.md`, adapters, area instructions,
  `lessons.md`, the base skills (`project-conventions`, `elyvan-cli`; `monorepo` for monorepos) and
  `docs/plans/` with the plan header convention, `docs/adr/README.md`, and
  `docs/development.md` (how to add the first app in a monorepo; how to run it in a single repo).
  `README.md` only when absent.

Defaults: `--ai standard`; scope `@<name>` (monorepo); git is not initialised (the repo already
exists); **dependencies are not installed** — `init` prints `pnpm install` as the next step.

Existing, populated repositories (apps already there) are **not** adopted in this plan; see Phase 6.

## Phase status

| Phase | Status | Commit | Notes |
|---|---|---|---|
| 1 — ADR 0027 and decisions | Done | — | ADR 0027 written (`Proposed`); decisions 1–5 answered by the human |
| 2 — Engine: plan an init | Done | — | Reuse `planProject`; zero apps; skip-and-list conflicts |
| 3 — Command `elyvan init` | Done | — | Flags, `--dry-run`, `--json`, non-empty directory rules |
| 4 — Zero-app project works end to end | Done | — | `add app`, `add package`, `doctor`, `sync`, `ai sync` on `apps: []` |
| 5 — E2E harness and docs | Done | — | Variant `init-empty` → `add app`; README, `elyvan-cli` skill, AGENTS, changeset |
| 6 — Adopt a populated repository | Pending | — | Not started, optional; separate ADR; only if wanted after Phase 5 |

Statuses: `Pending`, `Next`, `In progress`, `Done`, `Blocked`. `Done` only when every exit criterion
is validated.

## Phases

### Phase 1 — ADR 0027 and decisions

- Work: write ADR 0027 (`Proposed`): purpose of `init`; why a zero-app monorepo; conflict policy;
  relation to `create` and `ai init`; no CLI dependency in the repo.
- Exit criteria:
  - [x] Open decisions below answered by a human and recorded in the ADR.
  - [x] ADR listed in `docs/adr/README.md`.
- Validation: `pnpm check`.

### Phase 2 — Engine: plan an init

- Work: a planner that builds the file list from the base layer, the chosen shape (and app
  template for `single`) and the AI kit, with `apps: []` for a monorepo; compares it with the directory and returns `create` and `conflicts`. Guard against
  generating files that assume an app (CI, docker, env index) until an app exists.
- Exit criteria:
  - [x] Planner unit tests for both shapes: empty directory, directory with `.git`/LICENSE, directory with
        conflicting files (nothing planned over them), idempotent re-run reports nothing to do.
  - [x] Snapshot of the generated key files (existing plan snapshots now include `docs/plans/README.md`
        and `docs/adr/README.md`).
- Validation: `pnpm -C packages/cli vitest run`, `pnpm check`, `pnpm typecheck`.

### Phase 3 — Command `elyvan init`

- Work: `elyvan init [--shape single|monorepo] [--template <id>] [--name] [--scope] [--ai none|standard|full]
  [--agent …] [--dir] [--dry-run] [-y]` (no install step; `--template` required for `single`); allowed in a non-empty directory when no planned path exists (a `.git`
  directory is ignored); name defaults to the directory name; refuses when `elyvan.json` exists and
  points to `elyvan sync` / `ai sync`. Final message lists next commands (`elyvan add app …`).
- Exit criteria:
  - [x] `--dry-run` prints the plan and writes nothing; `--json` output documented.
  - [x] Conflicts are listed with the hint to move or remove them; nothing is partially written.
  - [x] `elyvan --help` and `elyvan init --help` describe the command.
- Validation: CLI tests, manual run in an empty and a README-only directory.

### Phase 4 — A zero-app project works end to end

- Work: verify and fix every command against `apps: []`: `add app`, `add package`, `doctor`, `sync`,
  `ai sync`, `skills`, `new`. `doctor` must not report the missing apps as drift.
- Exit criteria:
  - [x] Monorepo: `init` → `add app api --template fastify` → `add database --app api` produces a project that
        passes `pnpm check`, `typecheck`, `test`, `build`.
  - [x] `doctor` reports 0 errors at each step.
- Validation: the sequence above in a scratch directory; CLI tests.

### Phase 5 — E2E harness and docs

- Work: add the variants (`init-monorepo-empty`, `init-single`) to the harness (`validate-generation` skill); update README, the
  `elyvan-cli` skill (new row: "Bootstrap an empty repository"), generated and repository
  `AGENTS.md` (agent rules stay mirrored, §6), `docs/development.md`, and add a changeset.
- Exit criteria:
  - [x] Both variants pass locally and in the PR subset in CI.
  - [x] Skill and READMEs mention `init` as the first step for an existing empty repo.
- Validation: E2E harness, `pnpm check`, `pnpm test`.

### Phase 6 — Adopt a populated repository (optional)

- Work: `init --adopt` detecting existing apps/packages and recording them in `elyvan.json` without
  touching code. Needs its own ADR: detection rules, what `doctor`/`sync` may assume for foreign
  files.
- Exit criteria:
  - [ ] Decision to do it, taken after Phase 5.
- Validation: to be defined by that ADR.

## Decisions (answered by the human, 2026-11-06)

1. **Shape.** `init` receives the shape, `single` or `monorepo`. Consequence: `single` needs an app
   template, because a single repository without an app cannot get one later.
2. **Name.** The command is `elyvan init`.
3. **Docs set.** Everything that is base for the chosen shape, plus always the AI-agent support.
4. **Existing files.** Never overwrite README, `.gitignore` or `package.json`; an existing root
   `package.json` is a conflict until Phase 6.
5. **Install.** `init` does not run `pnpm install`.

## Risks

- Files assuming an app (CI, Docker, env index) generated without one — Phase 2 guard and tests.
- A zero-app monorepo exposing code paths never exercised — Phase 4 covers each command.
- Drift between this repository's agent rules and the generated ones — mirrored per `AGENTS.md` §6.

## Out of scope

- Installing the CLI into the repo (stays global; ADR 0026).
- Adoption of populated repositories (Phase 6, optional).

## Log

- 2026-11-06 — Phases 3–5 done: `elyvan init` (`commands/init.ts`, 8 CLI tests), zero-app sequence
  verified by hand (install, check, typecheck, test, build) and by the harness variants
  `init-monorepo-empty` (PR subset) and `init-single` (nightly): both pass locally. Docs, skill,
  README and changeset updated. Next: push and open the PR.
- 2026-11-06 — Phase 2 done: `planInit` (`engine/init.ts`) plans on top of `planProject`, which now
  accepts a monorepo with zero apps; no app-dependent file is generated without apps. The standard
  governance files gained `docs/plans/README.md` and `docs/adr/README.md` (also for `create`).
  Tests: 124 passing. Next: Phase 3.
- 2026-11-06 — Phase 1 done: decisions 1–5 answered, ADR 0027 written. Next: Phase 2.
- 2026-11-06 — Plan drafted after the question "is there a bootstrap/init command?". Nothing
  implemented. Branch stacked on `docs/cli-first-and-branch-from-main`, whose rules and
  `elyvan-cli` skill this work extends. PR #25 was abandoned by the human: the next PR, from this
  branch, carries all of it.
