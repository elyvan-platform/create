# ADR 0023 — `docker-compose.prod.yml` for self-hosting

- **Status:** Proposed
- **Date:** 2026-10-20

## Context

Discovery §2.6 makes Docker the single source of truth for deployment, with a `docker-compose.yml`
for development and a `docker-compose.prod.yml` for self-hosting, Railway being built on the same
Dockerfiles. The development compose and the Railway services exist (ADR 0013), but the production
compose was never generated. A project could therefore deploy only to Railway or by hand.

## Decision

1. **An engine-owned file.** `docker-compose.prod.yml` is generated when at least one app has the
   `docker` block. Like the other generated files, `elyvan add` rewrites it and `elyvan sync`
   regenerates it (ADR 0018).
2. **Contents** (`src/engine/production.ts`).
   - **Project name.** The project is named `<name>-prod`. The development compose takes the folder
     name, so the two never share containers, networks or volumes.
   - **PostgreSQL.** It is included only when an app uses `database`:
     - the image comes from `versions/`;
     - `POSTGRES_PASSWORD` is read from the `.env` next to the file, and compose fails without it;
     - the data lives in the `postgres-data` volume, mounted at `/var/lib/postgresql`, as the
       PostgreSQL 18 image declares;
     - there are no host ports, a `pg_isready` healthcheck and `restart: unless-stopped`.
   - **One database per app** (review of PR #17). Two apps in one database would share tables and
     Drizzle's database-wide migration journal. Each app therefore gets its own database, named
     after it:
     - a one-shot `postgres-databases` service creates the missing ones with the image's `psql`
       and `createdb`, so it is idempotent;
     - each app's `DATABASE_URL` names its own database.
   - **Migrations.** Each app that uses the database gets a one-shot `<app>-migrate` service:
     - it uses the same image and env file, and runs `pnpm db:migrate`;
     - it waits for `postgres-databases` to complete;
     - the app starts only after it completed successfully (`service_completed_successfully`).
     - Migrations stay the drizzle-kit ones (LES-008).
   - **Apps.**
     - **Build and settings.** Each app is built from its Dockerfile with the root as context, as
       Railway does, and reads its settings from `<app>/.env.production`. With the database,
       `DATABASE_URL` points at the `postgres` service.
     - **Host ports.** The host port comes from `<APP>_PORT`, defaulting to 3000, 3001… in app
       order.
     - **Health and restarts.** A Node `fetch` of `/ready` is the healthcheck (the images have no
       curl), with `restart: unless-stopped`.
   - **Reserved names.** An app named `postgres`, `postgres-databases` or `<app>-migrate` would
     collide with a generated service, so the engine refuses it with an error asking to rename the
     app.
   - **Not included.** The development stand-ins (Mailpit, RustFS) are left out, because
     production uses the providers (Resend, S3 or R2) through the env files. So is a reverse proxy
     or TLS: the host terminates TLS in front of the published ports.
3. **Documentation.**
   - **In the file.** The header says what to prepare.
   - **In `docs/development.md`.** It gains a "Self-hosting" section, with the env-file copies, the
     password and the `up` command.
4. **E2E.**
   - **Every variant with Docker.** The harness validates the file with `docker compose config`,
     after copying each `.env.example` to `.env.production`.
   - **`docker-monorepo`** (`production: true`) runs `up -d --build --wait` on free ports, checks
     every app's `/ready` from the host, then removes the stack with its volumes and images.

## Consequences

- **Validation** (2026-10-20, Docker Compose 5.6.0).
  - **`docker-monorepo`** (api with `database`, web, site): all five services were healthy, the
    migration service exited 0, and every app answered `/ready` 200 from the host. A table
    survived `down` and `up` (the volume persists).
  - **A Fastify app with `auth` and `docker`:** `<app>-migrate` applied the Better Auth migration,
    and a sign-up through the published port stored the user.
  - **Two Fastify apps with `auth` (the same `user` table) and `docker`:**
    - both migration services applied their migrations in their own database;
    - a sign-up on each app stored its user in that app's database only;
    - a second `up` reran the one-shot services successfully.
  - **Unit tests:** the file is generated only with Docker, migrations come first, each app gets
    its own database, and reserved names are refused.
  - **Harness:** the new production compose step passes.
- **Two services share one image.** Each app and its migration service declare the same image
  tag, so the build runs twice from the cache.
- **Follow-ups.**
  - Migrations before deploy on Railway (a pre-deploy command in `.railway/services.ts`); today
    they are not run there.
  - Backups of the `postgres-data` volume.
  - A reverse-proxy example (Caddy) for TLS.
