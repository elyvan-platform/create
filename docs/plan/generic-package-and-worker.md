# Plan — internal packages with any name, and the `worker` template

- **Status:** Done
- **Resume prompt:** ask
- **Next step:** none; human review of ADR 0031, push and pull request.

Decision: [ADR 0031](../adr/0031-generic-packages-and-worker-template.md). Planned with Opus,
implemented with Sonnet. Branch stacked on `feat/query-forms-blocks` (pull request 30).

## Phases

| Phase | Status | Last commit |
|---|---|---|
| 0 — Plan and ADR | Done | this commit |
| 1 — Generic packages | Done | `feat(cli): add internal packages with any name` |
| 2 — `worker` template | Done | `feat(cli): add the worker app template` |
| 3 — Docs and full E2E | Done | `docs: document the worker template and internal packages` |

## Phase 1 — Generic packages

- `blocks/package`; `ProjectSpec.packages`; per-instance package roots in `plan.ts`;
  `specFromManifest`; the `add package` command; name rules.
- Tests, `elyvan-cli` and `monorepo` skills, README, `init-monorepo-empty` E2E, changeset.

Exit:

- [x] `pnpm check`, `pnpm typecheck`, `pnpm test`
- [x] E2E `init-monorepo-empty`, `monorepo-all`, `add-to-monorepo`, `client-data`

## Phase 2 — `worker`

- `extends` in the template schema, unit loading and variant resolution.
- `templates/apps/worker`, `supports` lists, `worker` agent instructions.
- E2E `worker-single` and `add-worker-to-monorepo`, changeset.

Exit:

- [x] Unit tests
- [x] E2E `worker-single`, `add-worker-to-monorepo`, `fastify-services`, `fastify-database`

## Phase 3 — Docs

- Area instructions, repository and generated skills, `docs/stack.md`, generated `AGENTS.md`,
  README.

Exit:

- [x] `pnpm e2e --subset all` (variant resolution changed), then `pnpm check`

## Not in scope

Telegram and GitHub on workers (webhooks), Telegram long polling, API-to-worker job hand-off,
`create --package`, automatic consumer wiring, per-app development ports.

## Log

- 2026-12-08: plan written.
- 2026-12-08: all phases done; 33 E2E variants passed.
