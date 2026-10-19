# Lessons — Operational Memory

> Status: Current
> Last reviewed: 2026-10-17

Short rules distilled from real incidents, so mistakes already made are not repeated.
Governance lives in `AGENTS.md`; this file is memory. When a detailed rule lives elsewhere, the
lesson links to it instead of copying it.

The initial entries are generalised from `luso-ai/product-factory` (origin noted in each lesson).
Their evidence lives in that repository.

## How to use

- **Mandatory reading** before relevant work (engine, templates, blocks, versions, releases).
  For trivial docs changes, read the lessons of the area touched.
- Add a lesson only with evidence of reuse: it happened more than once, caused relevant rework,
  is likely to be repeated by another agent, revealed a wrong assumption, or can become a rule,
  test or guard. One-off fixes stay in the pull request description.

## Prevention levels

```text
P0 — documented only
P1 — covered by a checklist or template
P2 — covered by a test
P3 — covered by automated validation or CI
P4 — impossible to violate without failing a technical guard
```

## Index

| ID | Lesson | Prevention |
|---|---|---|
| [LES-001](#les-001--declare-the-validation-level-reached-never-more) | Declare the validation level reached, never more | P1 |
| [LES-002](#les-002--a-subset-of-variants-does-not-validate-the-whole) | A subset of variants does not validate the whole | P1 |
| [LES-003](#les-003--a-created-artifact-is-not-a-working-result) | A created artifact is not a working result | P1 |
| [LES-004](#les-004--explore-before-integrating-stop-at-the-third-failed-approach) | Explore before integrating; stop at the third failed approach | P1 |
| [LES-005](#les-005--verify-received-diagnoses-and-specs-against-the-code) | Verify received diagnoses and specs against the code | P1 |
| [LES-006](#les-006--a-technical-error-never-becomes-an-empty-or-silent-state) | A technical error never becomes an empty or silent state | P1 |
| [LES-007](#les-007--critical-configuration-has-a-single-effective-source) | Critical configuration has a single effective source | P1 |
| [LES-008](#les-008--migrations-exist-only-through-the-drizzle-kit-flow) | Migrations exist only through the drizzle-kit flow | P1 |
| [LES-009](#les-009--validate-with-the-pinned-pnpm-installed-directly) | Validate with the pinned pnpm, installed directly | P1 |

---

## LES-001 — Declare the validation level reached, never more

**Rule.** Every change states the highest validation level reached (V0–V5, defined in
[`testing.instructions.md`](.github/instructions/testing.instructions.md#validation-levels)) and
what blocked the next level. Never write a bare "ready" or "validated".

**Why.** Without a scale, "validated" hides the boundary between "tests passed locally" and
"works for a real user". It was the largest source of rework in `product-factory`: features were
declared ready with suites that never ran against the real dependency.

**Applies to.** Every final report and pull request.

**Prevention.** P1 — `AGENTS.md` §8 report format and the PR template.

**Origin.** `product-factory` LES-001.

---

## LES-002 — A subset of variants does not validate the whole

**Rule.** Validating one template, one shape or the PR subset is fine for directed work. A change
to the engine, to `versions/` or to a block shared by several templates must pass every affected
variant before it is declared done. Run `pnpm check` at the very end, after all files are written.

**Why.** In `product-factory`, filtered package checks passed while root typecheck and format
failed; formatting was the cheapest check and the most skipped, and the worst process incident
started with a red format check merged anyway.

**Applies to.** Engine, `versions/`, shared blocks, release.

**Prevention.** P1 — `validate-generation` skill; becomes P3 when CI runs the matrix.

**Origin.** `product-factory` LES-002.

---

## LES-003 — A created artifact is not a working result

**Rule.** Generated files are not a working project; a published package is not an installable
CLI; a created CI workflow is not a passing pipeline. State what was actually executed and
distinguish "technically complete" from "operationally validated".

**Why.** In `product-factory`, records and issues were created successfully while the real
outcome (a running agent, an operational tenant) never happened, and tests only checked the
record.

**Applies to.** Generation, distribution, CI, external integrations.

**Prevention.** P1 — validation levels V2–V5 make the difference explicit.

**Origin.** `product-factory` LES-003.

---

## LES-004 — Explore before integrating; stop at the third failed approach

**Rule.** For external services, frameworks, registries, auth, deploy and CI: first run a short,
explicit exploration with official documentation, trade-offs, plan/permission/token limits and a
concrete recommendation. Never invent fields, options or endpoints. After three **materially
different** failed approaches to the same goal, stop and return the decision to a human with the
symptom, hypotheses tested, evidence and risks. Re-running commands or fixing formatting does not
count as an approach.

**Why.** In `product-factory`, an agent integration went through several iterations (wrong
assignee, an invented API field, a plan limitation returning 403) before concluding the path was
not viable; a short documentation review would have revealed it first.

**Applies to.** Better Auth spike, GitHub Packages, Railway, Docker, every integration block.

**Prevention.** P1 — `AGENTS.md` §5–§6.

**Origin.** `product-factory` LES-004.

---

## LES-005 — Verify received diagnoses and specs against the code

**Rule.** A diagnosis or spec in a prompt is a hypothesis. Confirm against the repository which
file, route or contract actually serves the behaviour before implementing. When porting a pattern
from `product-factory`, read its code, not only its documentation. If verification contradicts
the request, flag it before proceeding.

**Why.** In `product-factory`, prompts pointed to wrong routes or non-existent files; agents
implemented them faithfully, tests passed, and the real behaviour stayed broken.

**Applies to.** Every bug report, spec and extraction from `product-factory`.

**Prevention.** P1 — `AGENTS.md` §5 and the `add-template` / `add-capability` skills.

**Origin.** `product-factory` LES-005.

---

## LES-006 — A technical error never becomes an empty or silent state

**Rule.** A `catch` never turns a failure into an empty list, a neutral state or a blank screen.
In the CLI: failures exit non-zero with a clear message, and a partial generation is reported,
never silent. In templates and blocks: distinguish auth errors (401/403) from technical errors
(5xx/network), propagate status, log safely and show an explicit error state.

**Why.** It was the most expensive recurring pattern to debug in `product-factory`: swallowed
errors made a missing deploy indistinguishable from a failed migration.

**Applies to.** CLI commands, engine, API clients and UI in templates.

**Prevention.** P1 — `cli.instructions.md` and `typescript.instructions.md`.

**Origin.** `product-factory` LES-006.

---

## LES-007 — Critical configuration has a single effective source

**Rule.** Every critical setting has one explicit, injected source — never hardcoded, never
duplicated per layer, never inferred from `NODE_ENV` when it is a policy decision. In this
repository: dependency versions live only in `versions/`; generated env is defined only by the
composed Zod schema, from which `.env.example` is generated. A derived list maintained by hand is
a second source. A configuration profile that was never exercised at runtime is not validated.

**Why.** In `product-factory`, three divergent API URL fallbacks across app, package and runtime
broke mobile connectivity; later, a canonical source existed but surfaces kept hand-filtered
copies, and the divergence came back.

**Applies to.** `versions/`, env schemas, Docker/Railway configuration, block declarations.

**Prevention.** P1 — `AGENTS.md` §4.4 and `bump-version-matrix`; target P3 with a check that
fails on versions outside `versions/`.

**Origin.** `product-factory` LES-008.

---

## LES-008 — Migrations exist only through the drizzle-kit flow

**Rule.** In the `database` block and every generated project: never hand-write SQL files in
`drizzle/`, never alter schema directly in the database, never edit the schema part of a
generated migration. Use `drizzle-kit generate` to create and the project's migrate script to
apply. A valid migration has coherent SQL, snapshot and `_journal.json`. The single exception is a
minimal, commented data backfill appended to a generated file when the schema change cannot apply
otherwise.

**Why.** In `product-factory`, a hand-written migration plus SQL applied directly produced
duplicate indexes outside the journal, failing migrations and manual cleanup.

**Applies to.** `database` block, templates that include it, its generated docs and skills.

**Prevention.** P1 — `blocks.instructions.md`; target P3 by applying migrations against a real
PostgreSQL in E2E.

**Origin.** `product-factory` LES-013.

---

## LES-009 — Validate with the pinned pnpm, installed directly

**Rule.** Before running E2E generation locally, check `pnpm --version` outside any project. If it
is not the version in `versions/matrix.json` (`runtime.pnpm`), put a directly installed copy of that
version first on `PATH` (e.g. `npm install --prefix <scratch> pnpm@<version>`, whose binary is in
`<scratch>/node_modules/.bin`) instead of relying on an older global pnpm switching to it through
`packageManager`, and confirm with `pnpm --version` in the same shell — a `PATH` entry naming a
missing folder fails silently (2026-10-19). Never record which pnpm "ships" with a Node version
without checking it.

**Why.** On 2026-10-18 the local global pnpm was 10.20.0 (the Phase 0.2 log had assumed Node 24
ships pnpm 12). It switched to a managed 12.14.0 copy installed with lifecycle scripts blocked,
whose `pnpm` bin is a shebang-less placeholder. Shells run it, but Turborepo executes it directly
and every monorepo task failed with `Exec format error (os error 8)` — a local environment
problem that looked like a template defect. CI installs pnpm directly and is not affected.

**Applies to.** Local E2E runs of monorepo variants, and any tool that spawns pnpm without a shell.

**Prevention.** P1 — README development notes and the `validate-generation` skill.

**Origin.** This repository, Phase 1a.
