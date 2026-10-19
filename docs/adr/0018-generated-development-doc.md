# ADR 0018 — Generated development doc

- **Status:** Proposed
- **Date:** 2026-10-19

## Context

Using the published 0.2.0 CLI on 2026-10-19 showed the following. A project generated with
`database`, `auth`, `email` and `storage` gets a README whose "Getting started" says only
`pnpm install`, `cp .env.example .env` and `pnpm dev`. Following it gives `/ready` 503: the
development services were never started and nothing was migrated. The README also leaves out
`db:migrate`, `storage:setup` and `auth:promote`.

The README is a static shape template. It cannot list block-specific steps, because `elyvan add`
never edits files it does not own (ADR 0011). A README that changed with the blocks would only be
reported as "review by hand".

## Decision

1. **Engine-owned `docs/development.md`.** The engine generates it like `docker-compose.yml`, and
   `elyvan add` rewrites it. It contains:
   - **First run:** the commands in order:
     - `pnpm install`;
     - copying each app's `.env.example`;
     - `docker compose up -d --wait` when there are development services, so that the setup scripts
       start once the services are healthy;
     - each app's `setup` scripts;
     - `pnpm dev`.
   - **Development services:** each service's local address and what it is for.
   - **Scripts:** the scripts the blocks add, per app in a monorepo. Commands are written to run
     from the root (`pnpm -C apps/api db:migrate`).
2. **`block.json` fields:**
   - **`setup`:** scripts to run once in each app after the services start. Examples are
     `db:migrate` and `storage:setup`. They are checked like `afterInstall`: each must be a
     script of the block or of a block it requires. Only app blocks may declare `setup`.
     `playwright` declares no `setup`, because `e2e:install` installs system packages.
   - **`scriptDescriptions`:** one line per script. Every script of an app or project block must
     have one, so a new script cannot be left out of the doc. Package blocks are exempt, since
     their `check`, `typecheck` and `test` are the workspace's usual scripts. Blocks that share a
     script name, such as `test:integration`, describe it the same way, and the first description
     wins.
   - **Service `description`:** optional. It is shown in the doc and ignored by the compose and
     CI renderers.
3. **README.** The README templates link to `docs/development.md` for projects with services or
   setup.
4. **Missing engine-owned files.** When an engine-owned file is missing, `elyvan add` now creates
   it instead of reporting it. This is the case for a project made by an older CLI, which lacks
   `docs/development.md`.

5. **`elyvan sync [--yes] [--dry-run]`.** The command regenerates the engine-owned files from
   `elyvan.json` with the running CLI, after an upgrade of elyvan or a mistaken edit:
   - It creates the missing ones.
   - It rewrites the ones that differ, after confirmation, because edits by hand are lost.
     Without a terminal, it needs `--yes`.
   - When files change, it records the running CLI's version in `elyvan.json` and reports that
     write.
   - It touches nothing else, and lists the apps where `pnpm env:example` must run.
   - `elyvan doctor` reports missing or differing engine-owned files under "generated" and points
     to `sync`.

   AI kit files stay with `elyvan ai sync`. New dependencies or catalog versions from a newer
   elyvan are not applied: that is a project upgrade workflow, which remains open.

## Consequences

- **Validation.** Unit tests cover:
  - the first-run order in both shapes;
  - `pnpm -C` commands in a monorepo;
  - the guards for `setup` and for missing descriptions;
  - `add` rewriting the file and recreating it when it is missing;
  - `sync` creating, confirming, rewriting and leaving other files alone.
- **Projects from 0.2.0.** They lack the file, and `elyvan doctor` reports it until
  `elyvan sync` or the next `elyvan add`.
