---
"@elyvan-platform/cli": minor
"@elyvan-platform/create": minor
---

Adds the `ci` capability (a generated GitHub Actions workflow) and the `database` capability for
Fastify (PostgreSQL with Drizzle, drizzle-kit migrations, a readiness check, a `docker-compose.yml`
service and a CI service). Fastify's `buildApp()` now takes `{ env, server }` and exposes the
validated environment as `app.env`.
