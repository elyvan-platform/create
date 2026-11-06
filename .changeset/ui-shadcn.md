---
"@elyvan-platform/cli": minor
---

The `ui` package is now shadcn/ui-style: its `Button` uses Tailwind, `class-variance-authority` and `tailwind-merge` instead of CSS Modules (new variants `destructive` and `outline`). Apps using it need the `tailwind` block; with both present the app stylesheet scans `packages/ui` automatically. Existing projects keep their old `ui` until it is replaced by hand.
