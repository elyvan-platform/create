---
name: bump-version-matrix
description: "Use when updating dependency versions in versions/ — routine bumps to the latest stable releases or a targeted upgrade of a framework (Next.js, Astro, Fastify, Expo, TypeScript, Zod, Vitest, etc.)."
---

> Status: Current
> Last reviewed: 2026-10-17
> Execution guide; does not redefine rules from `AGENTS.md`.

# Bump the Version Matrix

> The matrix format is defined in [ADR 0004](../../../docs/adr/0004-version-matrix.md)
> (`versions/matrix.json`). The detection script is cross-cutting work (plan §4); update the
> concrete commands here once it exists.

## Rules

- `versions/` is the only place dependency versions are defined (LES-007).
- Only stable releases. No beta, RC or canary versions in the matrix.
- Keep coherent families together (e.g. Expo SDK and its `expo-*` packages, React and
  `react-dom`, Sentry SDKs). Never bump one member of a family alone.

## Steps

1. List available updates and read the changelogs / migration guides of every major or
   framework-level bump.
2. Update `versions/` only.
3. Run the **full** E2E matrix (not the PR subset): `pnpm build && pnpm e2e --subset all`
   (pushes touching `versions/` also run it in CI).
4. If a bump needs template or block changes beyond the version: stop and flag (see
   `AGENTS.md` §9). Propose the change as separate work with its own validation.
5. Note notable changes in the Changeset.

## Validate

- Full E2E matrix green.
- Report the validation level reached and any variant not executed, with the reason.
