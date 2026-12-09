# Architecture Decision Records

> Status: Current
> Last reviewed: 2026-10-17

ADRs record structural decisions and their trade-offs. Use
[`docs/templates/adr.md`](../templates/adr.md).

## When an ADR is required

- New architectural pattern in the engine, templates or blocks.
- New runtime dependency in the CLI.
- Changes to the `block.json` or `elyvan.json` schemas.
- Distribution, release or versioning changes.
- Exceptions to a principle in `AGENTS.md` §4.

## Conventions

- File name: `NNNN-short-slug.md`, numbered sequentially.
- Status: `Proposed`, `Accepted`, `Superseded by NNNN`, `Rejected`.
- Accepted ADRs are not rewritten; a new ADR supersedes them.

## Index

| ADR | Title | Status |
|---|---|---|
| [0001](0001-discovery-decisions.md) | Discovery decisions | Accepted (template list extended by 0031) |
| [0002](0002-block-model.md) | Block model, `block.json` and the additive principle | Proposed |
| [0003](0003-elyvan-json-manifest.md) | `elyvan.json` project manifest | Proposed |
| [0004](0004-version-matrix.md) | Version matrix | Proposed |
| [0005](0005-testing-strategy.md) | Testing strategy | Proposed |
| [0006](0006-distribution-and-release.md) | Distribution and release pipeline | Proposed |
| [0007](0007-engine-generation-details.md) | Engine and generation details (Phase 1a) | Proposed |
| [0008](0008-cli-runtime-dependencies.md) | CLI runtime dependencies: Zod, no prompt library | Proposed |
| [0009](0009-astro-expo-and-version-constraints.md) | Astro and Expo templates, and their version constraints | Proposed |
| [0010](0010-ai-kit.md) | AI kit: catalogue, generation and the `ai` manifest section | Proposed |
| [0011](0011-add-by-replanning.md) | `elyvan add` by replanning and applying the difference | Proposed |
| [0012](0012-workspace-packages.md) | Workspace packages as TypeScript source, and CSS Modules for `ui` | Proposed |
| [0013](0013-service-and-ci-contributions.md) | Service, CI and build-script contributions | Proposed |
| [0014](0014-authentication-better-auth-spike.md) | Authentication: Better Auth spike and coverage matrix | Accepted (option A) |
| [0015](0015-authentication-layers.md) | Authentication layers on Better Auth | Proposed |
| [0016](0016-service-blocks-and-combined-files.md) | Service blocks and files for combined blocks | Proposed |
| [0017](0017-ai-sync.md) | `elyvan ai sync` | Proposed |
| [0018](0018-generated-development-doc.md) | Generated development doc | Proposed |
| [0019](0019-auth-clients.md) | Sign-in clients for Next.js and Expo | Proposed |
| [0020](0020-jobs.md) | Background jobs on PostgreSQL with pg-boss | Proposed |
| [0021](0021-audit.md) | Audit log written in the transaction of the change | Proposed |
| [0022](0022-rate-limits-request-ids.md) | Rate limits, request ids and trusted proxies | Proposed |
| [0023](0023-production-compose.md) | `docker-compose.prod.yml` for self-hosting | Proposed |
| [0024](0024-default-stack.md) | Default stack and the rule to follow it | Proposed |
| [0025](0025-tailwind-and-styles-index.md) | Tailwind block and the engine-owned styles index | Proposed |
| [0026](0026-postinstall-doctor.md) | `elyvan doctor` after every install, when the CLI is available | Proposed |
| [0027](0027-init-command.md) | `elyvan init` bootstraps an existing repository | Proposed |
| [0028](0028-cloudflare-workers.md) | Cloudflare Workers and per-template block contributions | Proposed |
| [0029](0029-mcp-server.md) | MCP servers with Better Auth as the authorization server | Proposed |
| [0030](0030-client-data-blocks.md) | Client data blocks and the providers index | Accepted |
| [0031](0031-generic-packages-and-worker-template.md) | Internal packages with any name and the `worker` template | Accepted |
| [0032](0032-grilling-and-sub-agent-workflow.md) | Grill first, then plan and implement in sub-agents | Proposed |
