# ADR 0024 — Default stack and the rule to follow it

- **Status:** Proposed
- **Date:** 2026-11-06

## Context

The CLI generates a stack through blocks, but nothing told agents which pieces to use for what the
blocks do not cover (client state, forms, styling, API docs, caching, backups). Agents then pick
different libraries per task. The product owner chose the pieces in
[`docs/stack.md`](../stack.md).

## Decision

1. **Default stack.** `docs/stack.md` lists the pieces. Agents use them, here and in generated
   projects, unless something is clearly better for the problem.
2. **Deviation is recorded.** Here: an ADR. In a generated project: a note in the final report.
3. **Shared models.** Zod schemas in `domain` are used by client forms and server validation.
4. **Propagation.** The generated `AGENTS.md` carries the rule and the table; existing projects
   get it with `elyvan ai sync --overwrite` (ADR 0017).
5. **Planned pieces.** shadcn/ui, Tailwind and NativeWind, TanStack Query, Zustand, React Hook
   Form, Testing Library, Swagger, Redis and Cloudflare backups have no block yet. Each needs its
   own block (and ADR where it changes an existing decision) in later work.

## Consequences

- TanStack Query and React Hook Form are blocks since [ADR 0030](0030-client-data-blocks.md).

- Supersedes the styling part of ADR 0012: `ui` moves from CSS Modules to shadcn/ui with
  Tailwind once that block is implemented. Until then `ui` stays as generated.
- The generated `AGENTS.md` names pieces the CLI cannot yet generate; the status column says so.
- Jobs stay on pg-boss; Redis is cache only. Backups follow the proposed policy in
  `docs/stack.md#backups`.
- NativeWind support for the pinned Expo version is checked when its block is built.
