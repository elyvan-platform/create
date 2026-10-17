# BLOCKED — Phase 0.4 exit criterion needs human action

> Written by the autonomous agent on 2026-10-18 (AGENTS.md §12). Delete this file once resolved;
> work resumes from `docs/plan/progress.md`.

## What

Phase 0.4 exit criterion: `pnpm create @elyvan-platform --help` works **from the registry** in a
clean environment. Everything up to publishing is implemented and validated; the publish itself
and its verification cannot be done by the agent.

## Why (each item needs a human)

1. **Merge to `main`.** The `Release` workflow (`.github/workflows/release.yml`) only runs on
   `main`, which the agent must never push to. Open a PR from `claude/upbeat-thompson-y3uhpn`,
   review, merge.
2. **Repository setting.** Settings → Actions → General → enable "Allow GitHub Actions to create
   and approve pull requests", so `changesets/action` can open the "Version Packages" PR. Merge
   that PR to publish `0.1.0`.
3. **Token for verification.** The local `gh` token has scopes `gist, read:org, repo, workflow`
   — no `read:packages`. GitHub Packages npm only accepts a classic PAT. Configure one as in the
   README Quick Start, then run `pnpm create @elyvan-platform --help` in a clean directory (or
   give the agent an environment with it, and it will run the `release` skill's verification).
4. **License conflict (decision).** `LICENSE` is MIT (from the initial commit), while the
   discovery decisions say proprietary / `UNLICENSED`, which both `package.json` files use. pnpm
   ships `LICENSE` inside the packages, so the published tarballs currently carry both. Decide:
   replace `LICENSE` with a proprietary notice, or change the decision and the `license` fields.

## Evidence

- CI green on `efe4161`: run 39080571884 (check, build, typecheck, test, changeset status).
- Local: `pnpm pack` of both packages, installed into clean projects outside the repository:
  `create-elyvan-platform --help` → exit 0; `create-elyvan-platform acme` → explicit "not
  available" error, exit 1; `elyvan --version` → `0.0.0`; `elyvan info --json` → valid JSON.
- `gh api orgs/elyvan-platform/packages?package_type=npm` → 403 "You need at least read:packages
  scope".

## Also awaiting review (not blocking)

Proposed ADRs 0002–0006 — see `docs/plan/progress.md`.

## Open risk to check at verification

Whether `pnpm create @elyvan-platform --help` forwards `--help` to the package or prints pnpm's
own help was not verifiable without the registry.
