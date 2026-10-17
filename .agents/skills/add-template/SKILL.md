---
name: add-template
description: "Use when adding a new app template (or a major rework of one) under templates/ — e.g. Next.js, Astro, Fastify or Expo — including its base layer, operational contract and E2E coverage."
---

> Status: Current
> Last reviewed: 2026-10-17
> Execution guide; does not redefine rules from `AGENTS.md`.

# Add an App Template

> The engine and harness arrive in Phase 1a. Until then, use this skill for design and review;
> update the concrete commands here when they exist.

## Before starting

- [ ] The template is in the approved plan (Next.js, Astro, Fastify, Expo).
- [ ] Read `templates.instructions.md`, `testing.instructions.md` and the relevant lessons
      (LES-005, LES-007).
- [ ] Look at how `luso-ai/product-factory` implements the stack (read-only; location in `AGENTS.md` §11). Verify against its
      **code**, not only its docs, and list what is Elyvan-specific and must be removed.
- [ ] Confirm the current stable version of the framework in its official docs; add or update it
      in `versions/` — never in the template.

## Steps

1. Create the template folder with only what the selected app needs to start:
   - one clean page/screen or the service endpoints;
   - `/health`, `/ready`, `/version` for services;
   - Zod-validated env with a per-capability extension point;
   - uniform scripts: `dev`, `build`, `check`, `typecheck`, `test`.
2. Design extension points so blocks can add files (folders + index files), never edit code.
3. Make it work in both shapes: single app and inside the monorepo (`apps/<name>`, using
   `@<project-name>/config`).
4. Register the template so the CLI can list and select it (`elyvan list`, wizard, flags).
5. Declare which blocks support it (update each block's `supports`).
6. Add the variants to the E2E matrix (PR subset and nightly).
7. Add or update the template's stack skill in the catalogue (Phase 2+).

## Validate

- E2E generation for single app and monorepo: generate → install → check → typecheck → test →
  build → runtime smoke.
- Confirm the generated output contains no `@elyvan/*`, `@elyvan-platform/*` or hardcoded
  versions.
- Report the validation level reached (V0–V5).

## Done when

- All variants pass E2E, docs/README updated, Changeset added.
