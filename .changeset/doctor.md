---
"@elyvan-platform/cli": minor
"@elyvan-platform/create": minor
---

Adds `elyvan doctor`: checks `elyvan.json`, the Node.js and pnpm versions, missing files and
`package.json` entries, and generated files that drifted, without changing anything (`--json` for
CI; exits 1 when it finds problems).
