# BLOCKED — Phase 0.4 exit criterion needs human action

> Written by the autonomous agent on 2026-10-18 (AGENTS.md §12). Supersedes the version removed
> in `716da5e`, which was deleted before the exit criterion was met. Delete this file once
> resolved; work resumes from `docs/plan/progress.md`.

## What

Phase 0.4 exit criterion: `pnpm create @elyvan-platform --help` works **from the registry** in a
clean environment. Nothing has been published yet, so it cannot be verified (V5).

## Why (each item needs a human)

1. **License conflict (decision).** `LICENSE` is still MIT while both `package.json` files declare
   `UNLICENSED`; pnpm ships `LICENSE` inside the tarballs. Decide: replace `LICENSE` with a
   proprietary notice, or change the decision and the `license` fields. Resolve before item 2.
2. **Merge the "Version Packages" PR** — <https://github.com/elyvan-platform/create/pull/2>
   (open). The `Release` workflow only publishes after it is merged to `main`.
3. **Token for verification.** The `gh` token still lacks `read:packages`; whether the npm token
   in `~/.npmrc` can read the org's packages can only be confirmed once something is published.

Resolved since the previous blocker: merge of PR #1 to `main`; Actions permission to create PRs
(the workflow opened PR #2).

## Evidence (2026-10-18, Node 24.11.0, pnpm 12.14.0, fresh empty directory)

- `pnpm view @elyvan-platform/create versions` → `E404 … npm package "create" does not exist
  under owner "elyvan-platform"`.
- `pnpm dlx @elyvan-platform/cli --version` → `ERR_PNPM_FETCH_404` (auth header was sent).
- `Release` runs 39081860655 and 39082510911 on `main`: green, but only ran `changeset version`
  and created/updated PR #2 — no publish step executed.
- `main`: `packages/cli/package.json` is `0.0.0`; `.changeset/initial-cli-skeleton.md` pending.
- `gh api orgs/elyvan-platform/packages?package_type=npm` → 403 "You need at least
  read:packages scope".

## Open risk to check at verification

Whether `pnpm create @elyvan-platform --help` forwards `--help` to the package or prints pnpm's
own help.

## Also awaiting review (not blocking)

Proposed ADRs 0002–0006 — see `docs/plan/progress.md`.
