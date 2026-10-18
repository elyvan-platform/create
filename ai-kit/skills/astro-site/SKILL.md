---
name: astro-site
description: "Use when building or reviewing the Astro site: pages, layouts, components, endpoints, middleware, SEO metadata, or deciding what renders on the server versus at build time."
---

# Astro Site

Execution guide for the Astro app. `AGENTS.md` keeps precedence.

## Structure

- The site renders on a Node server (`output: "server"`, `@astrojs/node` standalone);
  `pnpm start` runs `dist/server/entry.mjs`.
- Pages and endpoints live in `src/pages/`. A `.astro` file is a page; a `.ts` file exporting
  `GET`/`POST` functions is an endpoint. Files starting with `_` are not routes, so keep tests
  and helpers outside `src/pages/` or prefix them.
- `src/pages/health.ts`, `ready.ts` and `version.ts` are the operational endpoints; keep them.
- `src/middleware.ts` validates the environment when the server loads.

## Pages and components

- Keep pages server-rendered HTML first. Add client-side JavaScript only where interaction needs
  it, and as small as possible.
- Put shared markup in `src/layouts/` and `src/components/`; give every page a `<title>` and a
  meaningful description.
- A page that can be prerendered can export `const prerender = true`.

## Configuration

- Server variables go in `src/env/` (see `project-conventions`). Under `astro dev` values from
  `.env` arrive through `import.meta.env`, under `pnpm start` through `process.env`; the middleware
  merges both, so read them from the parsed `Env`.
- Only variables prefixed `PUBLIC_` may reach the browser.

## Checking

`pnpm typecheck` runs `astro check` (also checks `.astro` files). Biome only lints the
frontmatter of `.astro` files, so unused-variable rules are off for them.
