---
name: nextjs-app
description: "Use when building or reviewing the Next.js App Router app: pages, layouts, server and client components, route handlers, data fetching, metadata, or environment configuration."
---

# Next.js App

Execution guide for the Next.js app. `AGENTS.md` keeps precedence.

## Structure

- Routes live in `src/app/` (App Router). `layout.tsx` is the root layout; `page.tsx` files are
  pages; `route.ts` files are route handlers.
- `src/app/health`, `ready` and `version` are the operational endpoints; keep them.
- `src/providers.tsx` wraps the app in the providers blocks add to `src/providers/`; elyvan
  rewrites it, so add your own providers in the layout.
- `src/instrumentation.ts` validates the environment when the server starts.

## Components

- Components are Server Components by default. Add `"use client"` only to the smallest component
  that needs state, effects or browser APIs, and keep data fetching on the server.
- Pages and layouts export a default component (framework requirement); everything else uses
  named exports.
- Export `metadata` (or `generateMetadata`) from pages and layouts for titles and descriptions.

## Data and mutations

- Fetch on the server, close to where data is used. Handlers that must run per request export
  `const dynamic = "force-dynamic"`.
- Validate every input of a route handler or Server Action with Zod before using it, and return
  explicit error responses; never swallow a failure into an empty result.

## Configuration

- Server variables go in `src/env/` (see `project-conventions`). Only variables prefixed
  `NEXT_PUBLIC_` reach the browser, and they are inlined at build time.
- `typecheck` runs `next typegen` before `tsc`, so route types exist without a build.

## Pitfalls

- Importing server-only modules (env, secrets, database) from a client component leaks them into
  the bundle. Keep them in server code.
- Do not edit `next-env.d.ts`; it is generated and ignored by git.
