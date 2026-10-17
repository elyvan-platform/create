---
name: bump-version-matrix
description: "Use when updating dependency versions in versions/ — routine bumps to the latest stable releases or a targeted upgrade of a framework (Next.js, Astro, Fastify, Expo, TypeScript, Zod, Vitest, etc.)."
---

> Status: Current
> Last reviewed: 2026-10-17
> Execution guide; does not redefine rules from `AGENTS.md`.

# Bump the Version Matrix

> The matrix format and the detection script are defined in Phase 0.3 / 0.2. Update the
> concrete commands here once they exist.

## Rules

- `versions/` is the only place dependency versions are defined (LES-007).
- Only stable releases. No beta, RC or canary versions in the matrix.
- Keep coherent families together (e.g. Expo SDK and its `expo-*` packages, React and
  `react-dom`, Sentry SDKs). Never bump one member of a family alone.

## Steps

1. List available updates and read the changelogs / migration guides of every major or
   framework-level bump.
2. Update `versions/` only.
3. Run the **full** E2E matrix (not the PR subset).
4. If a bump needs template or block changes beyond the version: stop and flag (see
   `AGENTS.md` §9). Propose the change as separate work with its own validation.
5. Note notable changes in the Changeset.

## Validate

- Full E2E matrix green.
- Report the validation level reached and any variant not executed, with the reason.
