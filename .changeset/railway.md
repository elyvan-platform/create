---
"@elyvan-platform/cli": minor
"@elyvan-platform/create": minor
---

Adds the `railway` capability: Railway infrastructure as code with the official TypeScript SDK,
one service per app built from its Dockerfile with a `/ready` healthcheck, and a PostgreSQL
resource wired to apps that use the `database` capability. `pnpm railway:typecheck` validates the
configuration.
