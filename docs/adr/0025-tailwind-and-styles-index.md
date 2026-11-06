# ADR 0025 — Tailwind block and the engine-owned styles index

- **Status:** Proposed
- **Date:** 2026-11-06

## Context

ADR 0024 makes Tailwind the default styling for web. ADR 0012 rejected it for `ui` because a block
cannot edit the app's layout or CSS, and Tailwind needs a stylesheet imported by the layout.

## Decision

1. **Styles index.** A template may declare `stylesIndex` (the Next.js template: `src/app/globals.css`).
   - **Generation.** The engine generates that file in full, like `src/instrument.ts`: it imports
     every `.css` file that units add to the `styles/` folder next to it, sorted by path. With none,
     it holds only a comment.
   - **Layout.** The template layout imports `./globals.css` once. Blocks add stylesheets and never
     edit the layout.
   - **Engine-owned.** `elyvan add` and `elyvan sync` may rewrite the file.
2. **`tailwind` block** (Next.js, single and monorepo, capability).
   - **Files.** Tailwind v4 CSS-first: `src/app/styles/tailwind.css` (`@import "tailwindcss"`, shadcn
     theme variables for light and dark) and `postcss.config.mjs` with `@tailwindcss/postcss`.
   - **Dependencies.** `tailwindcss`, `@tailwindcss/postcss` and `postcss`, from the version matrix.
3. **`ui` becomes shadcn/ui-style.**
   - **Components.** `Button` uses Tailwind utilities with the theme variables, `class-variance-authority`
     variants and `cn` (`clsx` + `tailwind-merge`) on Radix `Slot`. CSS Modules are gone. `variant`
     gains `destructive` and `outline`.
   - **Scanning.** Tailwind does not scan workspace packages, so `tailwind/with/ui/` adds
     `src/app/styles/ui.css` with `@source` pointing at `packages/ui/src`. It applies when the app has
     `tailwind` and the project has `ui`.
   - **shadcn CLI.** Not configured; components are copied by hand (`components.json` is a follow-up).
4. **Biome.** The base `biome.json` enables `css.parser.tailwindDirectives`, so `@theme` and `@source`
   pass `pnpm check`. It has no effect without Tailwind.

## Consequences

- Projects created before this change have a layout that does not import `./globals.css`. `elyvan
  sync` writes the index, but the one-line import in `layout.tsx` must be added by hand before
  `elyvan add tailwind` has an effect there.
- Other styling blocks (and `ui` with shadcn, next) can add stylesheets the same way.
- Breaking for projects using the old `ui`: its CSS Modules `Button` is replaced, so the app needs
  `tailwind` (`elyvan add tailwind`). `elyvan ai sync` does not touch `ui`; copy it again or port it by
  hand.
- Supersedes the reason ADR 0012 gave for rejecting Tailwind.
