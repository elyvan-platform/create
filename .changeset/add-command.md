---
"@elyvan-platform/cli": minor
"@elyvan-platform/create": minor
---

Adds `elyvan add`: `add app <name> --template <id>` (monorepos), `add package <id>` and
`add <capability> [--app <name>]` on an existing project. New files are created, `package.json`
and the pnpm catalog get the entries they need and `elyvan.json` is updated; other existing files
are never edited and are listed for review.
