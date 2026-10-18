---
name: release
description: "Use when preparing or verifying a release of @elyvan-platform/cli and @elyvan-platform/create — Changesets, versioning, publishing to GitHub Packages and post-publish verification."
---

> Status: Current
> Last reviewed: 2026-10-17
> Execution guide; does not redefine rules from `AGENTS.md`.

# Release

> Pipeline: [ADR 0006](../../../docs/adr/0006-distribution-and-release.md). Workflow:
> `.github/workflows/release.yml` (`Release`). Config: `.changeset/config.json`.

## Rules

- Releases use Changesets and semver; publishing is automated through CI to GitHub Packages
  (scope `@elyvan-platform`).
- `@elyvan-platform/cli` and `@elyvan-platform/create` are released together with matching versions.
- Never publish from a local machine unless CI publishing is broken and a human approves it.

## How a release happens

1. Pull requests add changesets (`pnpm changeset`); CI fails when packages changed without one.
2. On merge to `main`, the `Release` workflow opens or updates the "Version Packages" pull request
   (`changeset version`).
3. Merging that pull request runs `pnpm release` (`pnpm build && changeset publish`) with
   `GITHUB_TOKEN`, then creates the git tags and GitHub releases.

One-time repository setting: Settings → Actions → General → "Allow GitHub Actions to create and
approve pull requests".

## Before releasing

- [ ] All pending Changesets describe user-facing changes accurately.
- [ ] Full E2E matrix is green on the release commit.
- [ ] README and docs reflect the released behaviour.

## Verify after publishing

1. In a clean environment with only the `read:packages` token configured, run
   `pnpm create @elyvan-platform --help`.
2. Generate at least one variant per template from the published package and run the E2E steps.
3. Report the validation level reached (V5 only when step 2 passed from the registry).

## If something is wrong

- Do not unpublish silently. Publish a fixed patch release and document the issue in its Changeset.
