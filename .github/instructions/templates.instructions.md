---
description: "Use when creating or changing app templates, the common base layer or the monorepo shape in templates/."
applyTo: "templates/**"
---

> Status: Current
> Last reviewed: 2026-10-17

# Templates

## Scope

- App templates: Next.js, Astro, Fastify, Expo, and `worker`, which reuses Fastify through
  `extends` (ADR 0031). Vite + React is out of scope.
- Project shapes: single app, or monorepo with pnpm workspaces + Turborepo + pnpm catalogs.
- Internal packages in generated monorepos use the `@<project-name>/*` scope chosen by the user.

## Base layer (always included)

TypeScript strict, Biome, uniform scripts (`dev`, `build`, `check`, `typecheck`, `test`),
`.editorconfig`, `.nvmrc` / `engines` (Node 24), `.gitignore`, README and the `elyvan.json`
manifest. Everything else is opt-in and lives in `blocks/`.

## Operational contract

- Environment validated with Zod; `.env.example` generated from the schema. One effective source
  per setting (see LES-007).
- Services expose `/health`, `/ready` and `/version`.
- Scripts have the same names in every app, so Docker, CI and Railway stay generic.

## Rules

- Minimal by default: a clean starting page/screen or endpoint set, no demo data, no fictional
  business features, no unused modules.
- Design for additive extension: extension points are folders and index files that blocks can
  add to (e.g. auto-registered Fastify plugins, per-capability env schema files).
- No dependency versions in template files; reference the version matrix.
- No reference to `@elyvan/*`, `@elyvan-platform/*` or any private package in generated output.
- Expo templates aim to be platform-neutral (iOS + Android); fall back to Android-first only
  with a documented reason.
- When a pattern comes from `product-factory`, verify it against its code (not only its docs)
  and generalise it (see LES-005).

## Definition of done

A template change is done only when E2E generation passes for every affected variant (single
app and monorepo) — see [`testing.instructions.md`](testing.instructions.md).
