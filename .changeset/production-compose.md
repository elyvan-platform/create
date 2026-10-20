---
"@elyvan-platform/cli": minor
---

Projects with the `docker` block get a generated `docker-compose.prod.yml` for self-hosting:

- **Apps.** Every app with a Dockerfile, with its settings in `<app>/.env.production`, a
  healthcheck on `/ready` and restarts. The host port comes from `<APP>_PORT`.
- **Database.** PostgreSQL on a persistent volume, with a one-shot `<app>-migrate` service that
  runs `pnpm db:migrate` before each app that uses the database starts.

`docs/development.md` gains a "Self-hosting" section with the steps, and `elyvan sync` adds both
to existing projects.
