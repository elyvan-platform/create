---
"@elyvan-platform/cli": minor
"@elyvan-platform/create": minor
---

Adds the authentication layers for Fastify apps, on Better Auth: `auth` (email and password
sessions by cookie or bearer token, platform roles, immediate revocation, `pnpm auth:promote`),
`security` (TOTP with backup codes, mandatory for superusers, and step-up for sensitive actions),
`tenancy` (tenants as organizations, resolved per route) and `permissions` (tenant roles and
permission codes). Each layer ships integration tests (`pnpm test:integration`). `create` and
`add` now generate the database migration after installing, and the `database` block keeps its
tables in `src/db/schema/`.
