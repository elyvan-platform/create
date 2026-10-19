---
name: vitest-testing
description: "Use when writing or fixing unit and integration tests with Vitest: test structure, testing endpoints, mocking, and running a single test."
---

# Vitest Testing

Execution guide for tests. `AGENTS.md` keeps precedence.

## Running

- `pnpm test` runs `vitest run` once. One file: `pnpm exec vitest run src/path/file.test.ts`;
  one test: add `-t "name"`; watch mode: `pnpm exec vitest`.

## Writing tests

- Place `*.test.ts` next to the code it tests. Import from `vitest` explicitly
  (`describe`, `it`, `expect`, `vi`).
- Test behaviour through the public surface: endpoints (`app.inject` for Fastify, calling route
  handlers or endpoint functions directly for Next.js and Astro), exported functions, parsed
  results. Cover the failure paths, not only the happy one.
- Keep tests independent: build fresh state in `beforeEach`, clean up in `afterEach`.
- Mock only boundaries you do not own (network, clock, third-party SDKs) with `vi.fn()` /
  `vi.spyOn()`; restore with `vi.restoreAllMocks()`.

## Rules

- Never skip, disable or weaken a test to make a run green; fix the code or the test and say why.
- A test that silently passes when a dependency (database, network) is missing is not coverage;
  fail loudly or report it as not executed.
