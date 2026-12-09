# AGENTS.md

> Status: Current
> Last reviewed: 2026-10-17

This is the canonical source of rules for any AI agent (Claude Code, Codex, GitHub Copilot)
working in this repository. Tool-specific files are thin adapters and never override it.

## 1. Purpose

Elyvan Create provides `elyvan`, a private CLI that:

1. creates TypeScript projects (single app or monorepo) with Next.js, Astro, Fastify and Expo;
2. evolves existing projects by adding apps, packages and capabilities;
3. distributes AI development tooling (agent instructions, skills, prompts, document templates).

Decisions: [`docs/discovery/cli-decisions.md`](docs/discovery/cli-decisions.md) ·
Plan: [`docs/plan/implementation-plan.md`](docs/plan/implementation-plan.md)

## 2. Document governance

| Document | Role |
|---|---|
| `AGENTS.md` | Canonical global rules (this file) |
| `CLAUDE.md`, `.github/copilot-instructions.md` | Thin adapters — point here, never redefine rules |
| `.github/instructions/*.instructions.md` | Technical rules per area |
| `.agents/skills/*/SKILL.md` | Task execution guides (non-normative) |
| `lessons.md` | Operational memory — **mandatory reading** before relevant work |
| `docs/adr/*` | Structural decisions and their trade-offs |
| `docs/discovery/*`, `docs/plan/*` | Approved decisions and phased plan |
| `docs/stack.md` | Default stack and where it is still planned |
| `docs/templates/*` | Templates for specs, plans, ADRs and PR descriptions |

Precedence on conflict: system/platform instructions → `AGENTS.md` → ADRs → area instructions → skills.

## 3. Repository map

| Path | Responsibility |
|---|---|
| `packages/cli` | `@elyvan-platform/cli` — `elyvan` bin, engine and commands |
| `packages/create` | `@elyvan-platform/create` — thin wrapper for `pnpm create @elyvan-platform` |
| `templates/` | Common base layer, app templates, monorepo shape |
| `blocks/` | Packages, capabilities and integrations, each described by `block.json` |
| `ai-kit/` | Agent instruction templates, skills catalogue, prompts, document templates |
| `versions/` | Version matrix — the only place dependency versions are defined |
| `tests/e2e/` | Generation harness |

Paths that do not exist yet are created in the phase that introduces them (see the plan).

## 4. Non-negotiable principles

1. **Generated projects are independent.** They never depend on this repository, on private
   packages or on Elyvan infrastructure. Reusable code is copied, not installed.
2. **Additive by construction.** Blocks add files; structured edits are limited to JSON/YAML.
   Never introduce code-modifying codemods without an ADR.
3. **Minimal by default.** Only the base layer is always included; everything else is opt-in.
   No demo data, fictional business features or unused modules in templates.
4. **Single version source.** Dependency versions live only in `versions/`. Never hardcode a
   version in a template or block.
5. **Shared operational contract.** Every generated app has Zod-validated env, a generated
   `.env.example`, uniform scripts (`dev`, `build`, `check`, `typecheck`, `test`), and every
   service exposes `/health`, `/ready` and `/version`.
6. **pnpm only. Node 24 LTS. English only.**
7. **Biome only** for lint and format — never ESLint or Prettier.
8. **`luso-ai/product-factory` is read-only reference.** Never modify it; extract patterns
   manually, generalise them and remove Elyvan product-specific concepts. See
   [§11](#11-reference-repository).

## 5. Before implementing

- [ ] Read `lessons.md` entries relevant to the area.
- [ ] Is this in the approved plan / phase? If not, stop and ask.
- [ ] Does an existing engine helper, block or template already solve it?
- [ ] Does the change keep generated projects independent and additive?
- [ ] Does it need an ADR (new architectural pattern, new dependency in the CLI, change to
      `block.json` or `elyvan.json` schema, distribution or release change)?
- [ ] For external tools/APIs (frameworks, registries, Better Auth, Railway): confirm behaviour
      in official documentation or real output — never assume.

## 6. Working rules

- Smallest coherent change. Clarity over cleverness.
- No new packages in this repository without real need and an ADR.
- No silent scope increase — out-of-plan work is proposed, not done.
- After 3 failed attempts at the same goal, stop, diagnose the root cause and propose a new
  approach before continuing.
- Update docs when reality changes (README, ADRs, instructions, skills).
- Every user-facing CLI change includes a Changeset.
- Commits follow Conventional Commits
  ([`commits.instructions.md`](.github/instructions/commits.instructions.md)). `main` is
  protected; all work goes through branches and pull requests.
- Follow the model workflow ([§6.1](#61-model-workflow)) and commit every task
  ([§6.2](#62-one-commit-per-task)); at session start check for open plans
  ([§6.3](#63-open-plans-at-session-start)).
- Use the CLI first, here too: to get a generated project (a fixture, a repro, a validation), run
  the built `elyvan` (`create`, `add`, `sync`, `doctor`) instead of assembling files by hand, and
  check `elyvan --help` before implementing something a command might already do.
- Agent rules apply to this repository and to every project it generates. A change to a rule in
  this file (CLI first, branching from `main`, plans on disk, open plans at session start, model
  workflow, commits) is mirrored in `ai-kit/governance/*/files/AGENTS.md.tmpl` and the `elyvan-cli`
  skill in the same change, or the reason it applies to one side only is stated (for example, the
  `postinstall` doctor hook exists only in generated projects).
- Use the default stack in [`docs/stack.md`](docs/stack.md) ([ADR 0024](docs/adr/0024-default-stack.md));
  deviate only when something is clearly better, and record it in an ADR.

### 6.1 Model workflow

Every task has two stages, in this order:

| Stage | Claude | OpenAI |
|---|---|---|
| 1. Analyse and plan | Opus | Astra |
| 2. Implement | Sonnet | Sol |

- Always use the **latest available version** of each model; never pin an old one.
- Stage 1 produces the plan: scope, affected files, approach, risks, and the validation from
  [§7](#7-validation-contract) that applies. Do not edit files before the plan exists.
- Stage 1 starts by grilling: load the `grilling` skill (what the user's `/grill-me` runs) and
  follow it before writing any plan that has open decisions. Look up facts in the repository
  yourself; ask the user only the decisions, in numbered rounds with a recommended answer each,
  and write the plan only after the user confirms the shared understanding. Skip it for trivial
  tasks (one-line plan) or when the request already settles every decision.
- After asking a round of questions, stop and wait for the user's answers. Do not edit files,
  write the plan, start a sub-agent, run commands that change anything or assume an answer,
  not even the recommended one, until the user has answered. Silence is not a "yes".
- In non-interactive mode (no user can answer: headless or CI runs, autonomous mode), still ask:
  write every question of each round, with its recommended answer, in the plan's Log (or a
  `Proposed` ADR when it is a lasting decision). Then answer it yourself, without waiting: follow
  the recommended answer, or define a different one when the repository or the request points
  elsewhere, and record the answer and its reason next to the question. Then go on. Stop instead
  when an answer would be irreversible, costly or outside the request.
- Run each stage in a sub-agent: after the grilling, a planning sub-agent (Opus / Astra) writes
  the plan from the settled decisions, and an implementation sub-agent (Sonnet / Sol) executes
  exactly that plan. The grilling itself stays in the main session, because only it can ask the
  user; pass the confirmed answers to the sub-agents in their prompts. Where the tool has no
  sub-agents, run the stages in order in one session.
- Stage 2 implements exactly that plan. If implementation reveals the plan is wrong or
  incomplete, go back to stage 1 and re-plan instead of improvising.
- A plan with more than one phase is written to disk in the repository before any phase starts
  (this repository: [`docs/plan/`](docs/plan/); a feature plan: `docs/plan/<slug>.md`), never kept
  only in the conversation, so that other agents or models can pick it up. It must make clear
  what is done and what is missing: a status per phase (`Pending`, `Next`, `In progress`, `Done`,
  `Blocked`), exit criteria as checkboxes, the last commit of each finished phase, and a "Next
  step" line. Update it in the same commit as the work it describes, and read it first when
  resuming. A phase is `Done` only when its exit criteria are validated.
- Trivial tasks (typos, one-line doc fixes) still state a one-line plan first, but may skip a
  separate planning pass.
- Where the tool cannot switch models (e.g. a single-model session), say so in the final report
  and still keep the plan-then-implement separation.

### 6.2 One commit per task

- Commit when each task is done and validated — one task, one commit (or a few focused commits
  if the task naturally splits). Never batch several tasks into one commit, and never leave a
  finished task uncommitted.
- Commit on a working branch, never on `main`. When the checkout is on `main`, first create a new
  branch from up-to-date `main`, then apply the changes there. Push only when asked or in autonomous mode
  ([§12](#12-autonomous-mode)).
- Do not commit failing work to look finished; if validation fails, fix it or report it.

### 6.3 Open plans at session start

Plans live in [`docs/plan/`](docs/plan/), one file per plan, each starting with this header (the `Status` and
`Resume prompt` lines are what agents search for, so keep them exactly in this form):

```markdown
- **Status:** Draft | In progress | Paused | Done | Cancelled
- **Resume prompt:** ask | never
- **Next step:** <the one thing to do next>
```

- A plan is **open** when its `Status` is `In progress` or `Paused`. A `Draft` is not approved
  work; `Done` and `Cancelled` are closed.
- **At the start of every session**, before any other work, list the open plans (for example
  `grep -lE '^- \*\*Status:\*\* (In progress|Paused)' [`docs/plan/`](docs/plan/)*.md`) and drop the ones with
  `Resume prompt: never`. If any remain, ask the user whether to resume. Show, for each: title,
  `Next step` and phases done out of total; with several, ask which one. Do not start new work
  first, and do not ask again in the same session.
  - **Resume:** read the plan and its log, set `Status` to `In progress` and continue at `Next
    step`.
  - **Not now:** change nothing; it is asked again next session.
  - **Never ask again for this plan:** set `Resume prompt: never` in the plan itself and add a
    log line; the plan stays open but is no longer offered.
- **When stopping** with a plan unfinished (the user ends the work, or the context runs out), set
  `Status: Paused`, update `Next step`, mark the phases accurately and add a line to the plan's
  `## Log` (date, what was done, what is left, anything the next agent must know), in the last
  commit or in a commit of its own.
- When the last phase is `Done` and validated, set `Status: Done`.

## 7. Validation contract

| Change touches | Minimum validation |
|---|---|
| Docs only | Consistency and link review |
| `packages/*` | `pnpm check` · `pnpm typecheck` · `pnpm test` |
| `templates/`, `blocks/`, `versions/` | the above + E2E generation for every affected variant |
| Release / distribution | the above + install from the registry in a clean environment |

E2E generation = generate → install → check → typecheck → test → build → runtime smoke
(`/health` for servers). Expo: typecheck + `expo export`; device runtime is declared
**not validated**.

Report the validation level actually reached (scale in
[`testing.instructions.md`](.github/instructions/testing.instructions.md#validation-levels)).
Never claim readiness beyond what was observed. A generated project that was not installed and
built is not validated.

## 8. Final report format

- Summary of the change
- Files changed
- **Validation:** exact commands and the result of each
- Validation not executed, concrete reason, residual risk
- Validation level reached
- Risks, limitations and follow-ups
- Changeset: added / not needed (and why)

## 9. Stop and flag when

- the task contradicts approved decisions, the plan or an ADR;
- the task would make generated projects depend on this repository or private packages;
- the task touches authentication, authorization or tenancy in an ambiguous way;
- a dependency upgrade requires template changes beyond a version bump.

## 10. Prohibited

- Hardcoding dependency versions outside `versions/`.
- Copying Elyvan product domains, licensing, entitlements or impersonation into blocks.
- Adding ESLint, Prettier, npm, yarn or bun configuration.
- Skipping, disabling or weakening tests to get CI green.
- Declaring a template or block done without E2E generation passing.

## 11. Reference repository

`luso-ai/product-factory` is the Elyvan platform monorepo whose proven patterns this CLI extracts.

| | |
|---|---|
| Remote | <https://github.com/luso-ai/product-factory> |
| Local clone (relative to this repository's root) | `../../luso-ai/product-factory` |

- Read-only: never edit, commit, push or run write operations (installs, migrations, scripts
  that change files) in it.
- Prefer the local clone; if it is missing, read from the GitHub remote. Do not clone it inside
  this repository.
- Its rules (`AGENTS.md`, `lessons.md`, Portuguese docs) apply to that repository only, not here.

## 12. Autonomous mode

When asked to execute the plan without supervision:

- Track state in [`docs/plan/progress.md`](docs/plan/progress.md). Read it first; update it at
  the end of every phase (status, last commit, next step) and whenever blocked.
- Per phase: plan (§6.1; non-interactive: write the grilling questions, answer them yourself and record both there) → implement → validate (§7) → update `progress.md` → commit → push to the **current
  working branch**. Never push to `main`, never force-push, never rewrite history.
- Reversible technical decisions: decide, record an ADR with status `Proposed`, list it under
  "Proposed ADRs awaiting human review" in `progress.md`, and continue.
- Real blockers — stop instead of working around them:
  - missing credentials, tokens or account/organisation settings (e.g. GitHub Packages);
  - decisions reserved for a human (e.g. the Phase 4.1 auth outcome);
  - three materially different failed approaches to the same goal (LES-004);
  - any situation listed in §9.

  Write `BLOCKED.md` at the repository root (what, why, evidence, what is needed), update
  `progress.md`, commit, push and stop.
- When the whole plan is complete, write `DONE.md` at the repository root with a summary,
  commit, push and stop.
- After a blocker is resolved, a human deletes `BLOCKED.md` and the work resumes from
  `progress.md`.
