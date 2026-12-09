---
name: add-template
description: "Use when adding a new app template (or a major rework of one) under templates/ — e.g. Next.js, Astro, Fastify or Expo — including its base layer, operational contract and E2E coverage."
---

> Status: Current
> Last reviewed: 2026-10-17
> Execution guide; does not redefine rules from `AGENTS.md`.

# Add an App Template

> Engine rules: [ADR 0002](../../../docs/adr/0002-block-model.md) and
> [ADR 0007](../../../docs/adr/0007-engine-generation-details.md). Existing templates to copy from:
> `templates/apps/fastify` (server) and `templates/apps/nextjs` (web).

## Before starting

- [ ] The template is in the approved plan (Next.js, Astro, Fastify, Expo, worker).
- [ ] A template that is a variation of another uses `extends` (ADR 0031) instead of copying it.
- [ ] It has `ai-kit/instructions/<id>.instructions.md.tmpl`.
- [ ] Read `templates.instructions.md`, `testing.instructions.md` and the relevant lessons
      (LES-005, LES-007).
- [ ] Look at how `luso-ai/product-factory` implements the stack (read-only; location in `AGENTS.md` §11). Verify against its
      **code**, not only its docs, and list what is Elyvan-specific and must be removed.
- [ ] Confirm the current stable version of the framework in its official docs; add or update it
      in `versions/` — never in the template.

## Steps

1. Create `templates/apps/<id>/` with `template.json` (`kind: "app"`, `defaultAppName`,
   `requires: ["env"]`, dependencies by name, scripts, `defaultScripts`, `env`) and `files/` with
   only what the app needs to start:
   - one clean page/screen or the service endpoints;
   - `/health`, `/ready`, `/version` for services;
   - `package.json.tmpl` (`name: "{{packageName}}"`, no scripts or dependencies) and a
     `tsconfig.json.tmpl` extending `{{tsconfigBase}}`;
   - uniform scripts: `dev`, `build`, `start` (servers), `check` (Biome +
     `pnpm env:example --check`), `typecheck`, `test`.
2. Design extension points so blocks can add files (folders + index files), never edit code.
3. Make it work in both shapes: single app and inside the monorepo (`apps/<name>`, using
   `@<project-name>/config`).
4. The CLI discovers the folder automatically (`elyvan list`, wizard, `--template`, `--app`).
5. Add the template's stack skill to `ai-kit/skills/` (tier `stack` in `ai-kit/kit.json`) and list it in
   `skills` of `template.json`.
6. Declare which blocks support it (each block's `supports.templates`, at least `env`), adding
   `variants/<id>/` files to blocks that need template-specific files.
7. Add variants to `tests/e2e/variants.ts` (one in the PR subset) and, if it runs a server, to
   `serverTemplates`; add a snapshot spec in `packages/cli/src/engine/plan.test.ts`.

## Validate

- `pnpm test` (snapshots: review, then `pnpm --filter @elyvan-platform/cli exec vitest run -u`).
- E2E generation for single app and monorepo: `pnpm build && pnpm e2e --variant <id>` for each
  affected variant (see `validate-generation`).
- Confirm the generated output contains no `@elyvan/*`, `@elyvan-platform/*` or hardcoded
  versions.
- Report the validation level reached (V0–V5).

## Done when

- All variants pass E2E, docs/README updated, Changeset added.
