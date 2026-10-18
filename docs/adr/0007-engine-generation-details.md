# ADR 0007 — Engine and generation details (Phase 1a)

- **Status:** Proposed
- **Date:** 2026-10-18

## Context

ADR 0002 left per-field details to the Phase 1a engine, compatible with its model. Implementing the
engine, the Fastify and Next.js templates and the monorepo shape required concrete decisions that
templates and blocks now depend on. They are recorded here so that later templates (Astro, Expo)
and Phase 3 `add` follow the same rules.

## Options considered

| Topic | Chosen | Alternatives rejected |
|---|---|---|
| Shipping assets | Copy `templates/`, `blocks/`, `versions/` into `dist/assets` at build | Separate assets package (needs an ADR, more publishing); download at runtime (not reproducible) |
| Per-template block files | `variants/<template>/` next to `files/` | One block per template (duplication); conditionals in files (a template language) |
| `package.json` contributions | Units ship partial `package.json(.tmpl)` files, deep-merged; scripts and dependencies only from manifests | Engine-only `package.json` fields in manifests (schema grows for every field) |
| Env schema files | Declarative `envVar({ … })` calls generated per unit | Generated raw Zod chains (Biome's chain formatting depends on the chain head, so output could fail `check`) |
| `.env.example` freshness | Part of `check` | A test (ADR 0002) — tests are opt-in, so the guard would vanish without a test block |
| Default `test` script | `node --test` until a block replaces it | No script (breaks uniform scripts); a placeholder that always passes (dishonest) |
| TypeScript at runtime | Node 24 type stripping for dev and scripts | `tsx` (one more dependency per app) |

## Decision

1. **Assets.** `packages/cli/scripts/copy-assets.ts` bundles the three folders into `dist/assets`;
   `assetsRoot()` uses it when present and the repository root otherwise. The E2E harness runs the
   built CLI, so it exercises the bundled copy.
2. **Template manifests** add `defaultAppName` (app templates, used by the wizard and `--yes`) and
   `defaultScripts` (scripts applied only when no unit defines them; `test: "node --test"`).
3. **Block variants.** A block applied to an app copies `files/` and then
   `variants/<template>/` for that app's template.
4. **`package.json`.** Every file named `package.json` is parsed after rendering and deep-merged
   with the other units' copies at the same path; differing values are an engine error. Such files
   must not contain `scripts`, `dependencies` or `devDependencies`: those come from manifests
   (ADR 0002 conflict rules apply). Field order: `name`, `version`, `private`, `type`,
   `packageManager`, `engines`, then the rest, then scripts and dependencies.
5. **JSON output** is re-serialised in Biome's format (tabs, expanded objects, short primitive
   arrays inline), so generated projects pass `biome check` before any formatter runs. A unit test
   runs the repository's Biome over every snapshot variant.
6. **Environment.** The `env` block (required by every app template) ships `src/env/define.ts`
   (`envVar`), `src/env/load.ts` (`loadEnv`, empty values count as unset) and
   `scripts/env-example.ts`. The engine writes `src/env/<unit>.ts` for every unit that declares
   variables, the engine-owned `src/env/index.ts` and `.env.example`. App `check` scripts run
   `pnpm env:example --check`, which regenerates the file from the Zod schema and fails on any
   difference; the engine and the script follow the same rendering rules, and E2E `check` proves
   they agree.
7. **Shapes.** The monorepo shape requires the `config` package block; monorepo apps extend
   `@<scope>/config/tsconfig.base.json` and get it as a `workspace:*` dev dependency. The single
   shape ships the same `tsconfig.base.json` at the root; a repository test keeps both copies
   identical. Placeholders available to app units: `name`, `scope`, `nodeVersion`, `pnpmVersion`,
   `packageName`, `appName`, `tsconfigBase`.
8. **Runtime TypeScript.** Fastify runs `src/server.ts` with Node's type stripping in `dev` and
   builds with `tsc` (`rewriteRelativeImportExtensions`); `start` runs `dist/`. Env files and
   scripts import with `.ts` extensions. Templates use erasable syntax only.
9. **Fastify extension point.** `buildApp()` registers, in file name order, every module in
   `src/plugins/` exporting `plugin`. `/ready` runs the `readinessChecks` that plugins push.
10. **`create` flags.** `--shape`, `--template` (single), `--app <name>:<template>` (monorepo,
    repeatable), `--scope`, `--with <block>` (repeatable, applied to every supporting app), `--dir`,
    `--no-git`, `--no-install`, `--yes`, `--dry-run`. Without a terminal, or with `--yes`, nothing
    is asked and defaults apply; a project name is required unless `--yes` is passed.
11. **Overwrites.** `create` only writes into a missing or empty directory and creates files
    exclusively. The explicit overwrite flag foreseen in ADR 0002 is deferred to Phase 3 (`add`).

## Consequences

- Positive: every generated variant passes `check` straight after generation; blocks stay purely
  additive; Astro and Expo can reuse the env block and the variants mechanism.
- Negative: two copies of `tsconfig.base.json` (guarded by a test); the `envVar` helper is one more
  copied file in every app; `.env.example` rendering rules live in two places (engine and
  generated script), guarded only by E2E `check`.
- Follow-ups: publish JSON Schemas for `block.json`, `template.json` and `elyvan.json`; decide the
  overwrite flag and `elyvan.json` migration with `add` in Phase 3.
