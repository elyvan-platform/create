# ADR 0012 — Workspace packages as TypeScript source, and CSS Modules for `ui`

- **Status:** Proposed (the `ui` styling decision is superseded by ADR 0025)
- **Date:** 2026-10-19

## Context

Phase 3 adds the monorepo packages `domain`, `api-client`, `ui` and `mobile-ui` (discovery §2.5;
`ui` was described as "web, shadcn/Radix"). They must be consumable by Fastify (tsc build, Node
runtime), Next.js, Astro and Expo without editing app code (ADR 0002), and work immediately after
`create` or `add`.

## Options considered

| Topic | Chosen | Alternatives rejected |
|---|---|---|
| Package format | TypeScript source (`exports: "./src/index.ts"`), no build | Build to `dist` (consumers need the build first: dev watch, task ordering, stale output) |
| `ui` styling | CSS Modules + Radix primitives, copied into the project | Tailwind (shadcn default): every consuming app would need Tailwind set up, i.e. editing its layout and CSS, which `add` cannot do |

Checked on 2026-10-19 in a generated monorepo with all four templates: a source package imported
by every app passed typecheck and build; Fastify's `tsc` keeps the bare import and Node strips the
package's types at runtime (its real path is outside `node_modules`); `/health` answered with a
value from the package.

## Decision

1. Packages are TypeScript source with `exports: { ".": "./src/index.ts" }`, the uniform scripts
   `check`, `typecheck` and `test` (`node --test` until a test block supports packages), and
   extend `<scope>/config/tsconfig.base.json`. Apps opt in by adding `"<scope>/<pkg>":
   "workspace:*"`; `add package` does not wire consumers automatically.
2. `ui` keeps the shadcn principle (components copied into and owned by the project) and Radix for
   behaviour, but styles with CSS Modules. A Tailwind capability can be added later as its own
   block, with the template extension point it needs.
3. Package code avoids runtime-specific APIs where it is shared (`domain`, `api-client`: no Node,
   DOM-only or `crypto.randomUUID`).

## Consequences

- Positive: packages work in every app type with no configuration; no build ordering.
- Negative: consumers compile the package source (slower than prebuilt output in very large
  workspaces); `ui` diverges from the shadcn registry styling.
- Follow-ups: Vitest support for packages; a Tailwind block if teams ask for it.
