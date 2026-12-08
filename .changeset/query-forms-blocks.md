---
"@elyvan-platform/cli": minor
---

Next.js and Expo apps now render an engine-owned `src/providers.tsx` around the app (ADR 0030).
In projects generated earlier, run `elyvan sync` and wrap the root layout's content in
`<Providers>` by hand.
