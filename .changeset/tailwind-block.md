---
"@elyvan-platform/cli": minor
---

New `tailwind` block for Next.js apps (Tailwind v4 with shadcn theme variables). Next.js apps now import a generated `src/app/globals.css` that collects the stylesheets blocks add under `src/app/styles/`, and the base `biome.json` enables Tailwind directives. Next.js projects created before this release need `import "./globals.css";` in `src/app/layout.tsx` before `elyvan add tailwind` takes effect.
