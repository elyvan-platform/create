# ADR 0006 — Distribution and release pipeline

- **Status:** Proposed
- **Date:** 2026-10-18

## Context

ADR 0001 chose private distribution through GitHub Packages under `@elyvan-platform`. Two packages
are needed (plan §1): `pnpm create @elyvan-platform` resolves to `@elyvan-platform/create`, and the
`elyvan` bin must be installable on its own. `main` is protected, and releases must be automated
(release skill).

## Options considered

| Option | Pros | Cons |
|---|---|---|
| A. Changesets + `changesets/action` on `main`, publishing with `GITHUB_TOKEN` | Version PR is reviewable; no long-lived secret; package linked to the repository | Needs "Allow GitHub Actions to create and approve pull requests" enabled |
| B. Tag-triggered workflow running `pnpm publish` | Simple | Manual versioning and changelogs; easy to forget `create` |
| C. Publish from a developer machine | No CI setup | Not reproducible; forbidden by the release skill |

## Decision

Option A.

- `@elyvan-platform/cli` owns the bin `elyvan`, the engine and the commands, and exports `run()`.
- `@elyvan-platform/create` has a single bin that calls `run(["create", ...args])` and depends on
  the CLI through `workspace:*`, which pnpm rewrites to the exact version on publish.
- Both packages are a Changesets `fixed` group: they always share one version.
- `publishConfig.registry` is `https://npm.pkg.github.com`, `access` is `restricted`, and the
  `repository` field points at `elyvan-platform/create` so the package inherits the repository's
  access.
- The `Release` workflow runs on pushes to `main`: it opens or updates the "Version Packages" pull
  request; after that pull request is merged it builds, validates and runs `changeset publish`
  (which calls `pnpm publish --registry <publishConfig.registry>`) authenticated with
  `GITHUB_TOKEN` (`packages: write`).
- CI fails on a branch whose package changes have no changeset (`changeset status --since`).
- The CLI has no runtime dependencies in this phase (argument parsing uses `node:util`
  `parseArgs`).

## Consequences

- Positive: no personal token in CI; versions and changelogs come from reviewed changesets.
- Negative: every consumer needs a classic PAT with `read:packages`; the first publish can only
  be verified after a human merges to `main`.
- Follow-ups: verify the first publish (V5) with the release skill; a public `create-elyvan`
  remains deferred.
