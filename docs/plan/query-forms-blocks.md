# Plan — `query` and `forms` blocks

- **Status:** Done
- **Resume prompt:** ask
- **Next step:** none; human review of ADR 0030 and of the pull request.

Decision: [ADR 0030](../adr/0030-client-data-blocks.md). Planned with Opus, implemented with Sonnet.

## Phases

| Phase | Status | Last commit |
|---|---|---|
| 0 — Plan and ADR | Done | this commit |
| 1 — Providers index in the engine and templates | Done | `feat(cli): add the engine-owned providers index` |
| 2 — `query` block | Done | `feat(cli): add the query block` |
| 3 — `forms` block | Done | `feat(cli): add the forms block` |
| 4 — Docs and full E2E | Done | `docs: mark TanStack Query and React Hook Form as blocks` |

## Phase 1 — Engine and templates

- `schema.ts`, `units.ts`: template field `providersIndex` (app templates only); `loadUnits`
  rejects an app block that requires a package block and supports `single`.
- `plan.ts`: generate `src/providers.tsx` (non-kebab-case module names are an `EngineError`); add
  the `workspace:*` dependency for required packages. `add.ts`: the index is engine-owned.
- Next.js and Expo `template.json` and root layouts render `<Providers>`.
- Tests in `plan.test.ts` and snapshots.

Exit:

- [x] `pnpm check`, `pnpm typecheck`, `pnpm test`
- [x] `pnpm e2e` (PR subset) and the other Next.js and Expo variants

## Phase 2 — `query`

- `blocks/query`: `src/query/retry.ts` and `client.ts`; `src/providers/query.tsx` per template;
  retry test with `node:test` (Expo) and Vitest (`with/vitest`, Next.js).
- `versions/`: `@tanstack/react-query`. Skill `client-data`, `kit.json`, `elyvan-cli` table.
- E2E variants `client-data` (create) and `add-client-data` (add); CLI test for `add query`.

Exit:

- [x] Unit tests
- [x] E2E `client-data` and `add-client-data`, with both retry tests executed

## Phase 3 — `forms`

- `blocks/forms`: `src/forms/use-zod-form.ts`, without `any` or casts.
- `versions/`: `react-hook-form`, `@hookform/resolvers`. Skill, table and E2E variants.

Exit:

- [x] Unit tests
- [x] E2E `client-data` and `add-client-data`

## Phase 4 — Docs

- `docs/stack.md`, generated `AGENTS.md` stack table, `README.md`, `blocks.instructions.md`,
  ADR 0024 note, changeset.

Exit:

- [x] `pnpm e2e --subset all` (`versions/` changed), then `pnpm check`

## Not in scope

Browser-to-API transport for Next.js (CORS or proxy), API URL and client instance, sign-in
wiring, server errors on form fields, SSR hydration, devtools, Zustand, Testing Library, Astro,
single-app projects.

## Log

- 2026-12-08: plan written.
- 2026-12-08: all phases done; 31 E2E variants passed. A form using a `domain` schema was
  compiled by hand in a generated project (Next.js build, Expo typecheck and export).
