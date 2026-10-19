---
name: add-capability
description: "Use when adding or changing a block in blocks/ — a package, tooling capability, service capability or integration — including its block.json, contributions and E2E coverage for both create and add."
---

> Status: Current
> Last reviewed: 2026-10-17
> Execution guide; does not redefine rules from `AGENTS.md`.

# Add a Block (Package, Capability or Integration)

> `block.json` is defined in [ADR 0002](../../../docs/adr/0002-block-model.md), engine details in
> [ADR 0007](../../../docs/adr/0007-engine-generation-details.md). Example: `blocks/vitest`
> (`variants/<template>/` for template-specific files). `elyvan add` arrives in Phase 3; until then
> blocks are validated through `create --with <block>` only.

## Before starting

- [ ] The block is in the approved plan and its phase has started.
- [ ] Read `blocks.instructions.md` and the relevant lessons (LES-004 for external services,
      LES-007 for config, LES-008 for database).
- [ ] For external services or libraries: confirm behaviour and current stable versions in
      official documentation. Do not invent options, endpoints or fields.
- [ ] If porting from `luso-ai/product-factory` (location in `AGENTS.md` §11): read the code, remove Elyvan product concepts
      (products, licensing, entitlements, impersonation, tenants unless the block is `tenancy`).

## Steps

1. Create the block folder with its files and `block.json`:
   - `supports` (templates and shapes), `requires` (other blocks);
   - npm dependencies as version-matrix references;
   - env variables (added to the composed Zod schema and `.env.example`);
   - compose services, CI steps and related skills, when applicable.
2. Keep it additive: new files and declared contributions only. If you need to edit existing
   code, stop and propose an extension point in the template instead.
3. If the block brings a stack skill, add it to `ai-kit/skills/` (tier `stack` in `ai-kit/kit.json`)
   and list it in `skills` of `block.json`.
4. Add a minimal README section for the generated project explaining how to use the block.
5. Add E2E variants in `tests/e2e/variants.ts`: every supported template, through `create`
   (`--with <block>`) and, from Phase 3, through `add` on an existing generated project.

## Validate

- E2E for every supported template, both paths (`create` and `add`).
- Blocks with services (database, docker) run against the real service in CI; a suite that skips
  without it is reported as not executed.
- Report the validation level reached (V0–V5).

## Done when

- All supported variants pass, `supports` is accurate, docs updated, Changeset added.
