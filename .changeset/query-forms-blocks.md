---
"@elyvan-platform/cli": minor
---

New blocks for Next.js and Expo in monorepos (ADR 0030): `query` (TanStack Query, brings
`api-client`) and `forms` (React Hook Form with Zod, brings `domain`).

Next.js and Expo apps now render an engine-owned `src/providers.tsx` around the app. In projects
generated earlier, run `elyvan sync` and wrap the root layout's content in `<Providers>` by hand.
