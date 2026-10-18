# ADR 0001 — Discovery decisions

- **Status:** Accepted
- **Date:** 2026-10-17

## Context

Elyvan needs a single CLI to create TypeScript projects with the stacks already proven in
`luso-ai/product-factory`, evolve them, and distribute AI development tooling. Discovery compared
the existing platform with prior art (create-t3-app, create-better-t-stack, the shadcn registry,
the open Agent Skills ecosystem).

## Decision

The decisions recorded in [`docs/discovery/cli-decisions.md`](../discovery/cli-decisions.md) are
accepted as the baseline. The most structural ones:

1. Private distribution through GitHub Packages (`@elyvan-platform`), pnpm only, Node 24 LTS,
   English only.
2. App templates: Next.js, Astro, Fastify, Expo. Vite + React is out of scope.
3. Generated projects are independent: reusable code is copied (shadcn-style), never installed
   from private packages.
4. Additive by construction: blocks add files; structured edits only on JSON/YAML.
5. Single version matrix, latest stable, validated by E2E; generated monorepos use pnpm catalogs.
6. Docker is the single deployment source; Railway is configured on top of the same Dockerfiles.
7. Authentication starts with a Better Auth spike; it is adopted only if it covers the current
   model without losses.
8. AI kit in the open Agent Skills format, targeting Claude Code, Codex and GitHub Copilot, with
   governance levels `none` / `standard` / `full`.

## Consequences

- Positive: projects stay owned by their developers; one artifact serves Docker and Railway;
  skills work across agents; versions stay coherent.
- Negative: copied code is not updated automatically (an `upgrade` command is deferred); the
  E2E matrix grows with every template and block; GitHub Packages requires a `read:packages`
  token for every user.
- Follow-up ADRs (Phase 0.3): block model and `block.json` schema, `elyvan.json` schema,
  version matrix format, testing strategy.
