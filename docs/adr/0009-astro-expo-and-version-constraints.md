# ADR 0009 — Astro and Expo templates, and the constraints they put on the version matrix

- **Status:** Proposed
- **Date:** 2026-10-18

## Context

Phase 1b adds Astro and Expo. The plan required a short check of platform-neutral Expo setup
first, with Android-first as the fallback. Checks against the registry and real installs
(2026-10-18) found:

- Expo SDK 58 (`bundledNativeModules.json`) pins `react` and `react-dom` to 19.3.0; the matrix had
  19.3.1 for Next.js. React Native requires `react` to match its renderer exactly, and a pnpm
  catalog holds one version per package, so a monorepo cannot mix them.
- `@astrojs/check` 0.9.10 declares `typescript ^5 || ^6`; Expo SDK 58 expects `typescript ~6.0.3`.
  The matrix had TypeScript 7.0.2.
- `expo export --platform ios --platform android` bundles both platforms on Linux with pnpm's
  default isolated linker, catalogs and an Expo Router app; no native toolchain is needed.
- Expo inlines `EXPO_PUBLIC_*` variables only for literal `process.env.NAME` reads; under
  `astro dev` `.env` reaches `import.meta.env` but not `process.env`, and under `node` the reverse.

## Options considered

| Topic | Chosen | Alternatives rejected |
|---|---|---|
| React version | 19.3.0 for every template (Expo's pin) | Per-template versions (impossible in one catalog) |
| TypeScript version | 6.0.3 for generated projects | 7.0.2 with `tsc` instead of `astro check` (no `.astro` checking) and an Expo version warning |
| Expo platforms | iOS + Android (platform-neutral) | Android-first (no problem found that would justify it) |
| Expo env source | Explicit `publicEnv` map passed to `loadEnv` | Reading `process.env` as an object (always empty in the bundle) |
| Astro env source | `import.meta.env` merged with `process.env` (runtime wins) | `astro:env` (a second env system next to the shared Zod schema) |
| Astro rendering | `output: "server"` with `@astrojs/node` standalone, like `product-factory` | Static output (no runtime `/health`, `/ready`, `/version`) |

## Decision

1. **Version constraints.** The React family follows the Expo SDK's pinned React version, and
   TypeScript follows the newest major that both the Expo SDK and `@astrojs/check` support. This
   repository's own tooling keeps its own TypeScript (root catalog). The `bump-version-matrix`
   skill checks both constraints before any bump.
2. **Expo** is platform-neutral (`platforms: ["ios", "android"]`), uses Expo Router with routes in
   `src/app/`, validates its environment from `src/env/public.ts` at startup, and is validated by
   typecheck + `expo export` for both platforms. Device runtime is declared not validated. The
   `vitest` block does not support Expo yet.
3. **Astro** renders on a Node server (`pnpm start` runs `dist/server/entry.mjs`), exposes the
   operational endpoints as plain `GET` functions in `src/pages/`, validates its environment in
   `src/middleware.ts`, and type-checks with `astro check`.
4. **TypeScript 6 defaults `types` to `[]`**, so templates that use Node APIs list
   `"types": ["node"]` explicitly.
5. **Biome and Astro.** Biome only parses the frontmatter of `.astro` files; the generated
   `biome.json` turns off `noUnusedImports` and `noUnusedVariables` for `**/*.astro`, as Biome's
   documentation recommends.

## Consequences

- Positive: all four templates share one catalog and pass the same pipeline in both shapes; Expo
  needs no native toolchain in CI.
- Negative: generated projects are one TypeScript major behind this repository; React upgrades wait
  for the Expo SDK; Expo apps must list public variables twice (schema and `publicEnv`). Since
  ADR 0019 the engine generates `publicEnv` for the blocks' variables.
- Follow-ups: move to TypeScript 7 when Expo and `@astrojs/check` support it; revisit Expo env when
  the first block with mobile variables arrives (Phase 3, `api-client`); Vitest for Expo.
