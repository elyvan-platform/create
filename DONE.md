# DONE — implementation plan complete

> Written by the autonomous agent on 2026-10-19 (AGENTS.md §12). Every phase of
> [`docs/plan/implementation-plan.md`](docs/plan/implementation-plan.md) is `Done` in
> [`docs/plan/progress.md`](docs/plan/progress.md). All work is on the `phase-1a` branch;
> nothing was pushed to `main`.

## What exists

- **CLI** `@elyvan-platform/cli` (`elyvan`) and `@elyvan-platform/create`. Commands: `create`,
  `add`, `doctor`, `ai init|sync`, `skills`, `new`, `info`, `list`.
- **Templates.** Fastify, Next.js, Astro and Expo apps in single-app and monorepo shapes, on a
  shared base: Biome, strict TypeScript, Zod env with a generated `.env.example`, and `/health`,
  `/ready` and `/version`.
- **Blocks:**

  | Group | Blocks | Notes |
  |---|---|---|
  | Packages | `config`, `domain`, `api-client`, `ui`, `mobile-ui` | |
  | Tooling | `vitest`, `playwright`, `database`, `docker`, `railway`, `ci`, `sentry` | |
  | Authentication | `auth`, `security`, `tenancy`, `permissions` | Better Auth (ADR 0014 option A, ADR 0015) |
  | Services | `email`, `storage` | Mailpit and RustFS in development |
  | Integrations | `openrouter`, `telegram`, `github` | |
- **AI kit.** `AGENTS.md`, adapters for Claude Code, Codex and Copilot, area instructions,
  lessons and 15 skills, with prompts producing both documents and agent commands.
- **Version matrix and releases.** One version matrix in `versions/`; Changesets for releases.
- **CI.** A PR subset on every push; the full E2E matrix nightly, on `versions/` changes and on
  demand.

## Validation reached

- **Tests.** 103 unit tests.
- **E2E.**
  - 18 E2E variants pass locally (`CI=true`) and in CI. Last confirmation on `5910405`: runs
    39240597314 (PR subset) and 39240649699 (full matrix).
  - Every variant runs install → check → typecheck → test → build → integration tests → tree
    unchanged → `doctor` → server smoke tests (and Docker image builds where present).
  - Server templates reach V4 (started and answered). Expo reaches V3 plus `expo export`; device
    runtime is not validated.
- **Integration tests.** They run against real PostgreSQL, Mailpit and RustFS, and local fakes for
  third-party APIs. Auth: 40 tests; with `email`, 47.
- **Not executed.** The real Resend, AWS S3/R2, OpenRouter, Telegram and GitHub APIs (no keys); the
  generated CI workflow on GitHub; `railway config plan|apply`; an agent actually loading the AI
  kit.

## Needs a human

1. **Review the Proposed ADRs:** 0002–0013, 0015 (auth layers), 0016 (services and combined-block
   files, including RustFS instead of MinIO), and 0017 (`ai sync`).
2. **Merging and releasing.** Merge `phase-1a` into `main`, then release with the pending
   changesets.
3. **Follow-ups:**
   - The auth layers, services, integrations, `database` and `sentry` support Fastify only.
   - Web (Next.js) and Expo auth clients are not integrated yet; the Expo SDK 58 client is
     unverified.
   - Next.js Docker images are large (`output: "standalone"`).
   - This repository's `CLAUDE.md` does not import `@AGENTS.md`.
   - Commit `297832c` used the non-allowed commit type `style`; history was not rewritten.
4. **Resuming autonomous work.** Delete `DONE.md` and add new phases to the plan.
