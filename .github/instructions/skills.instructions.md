---
description: "Use when writing or changing agent skills, either this repository's own skills in .agents/skills or the distributed catalogue in ai-kit/."
applyTo: ".agents/skills/**,ai-kit/**"
---

> Status: Current
> Last reviewed: 2026-10-17

# Agent Skills

## Two kinds of skills

| Location | Audience |
|---|---|
| `.agents/skills/` | Agents developing **this** repository |
| `ai-kit/` (Phase 2) | Catalogue distributed to generated projects |

Patterns that prove useful in `.agents/skills/` are later generalised into the catalogue.

## Format

- Open Agent Skills format: one folder per skill with a `SKILL.md` file and optional
  `references/`.
- Frontmatter: `name` (kebab-case, equal to the folder name) and `description` (states **when**
  to use the skill, specific enough to trigger correctly).
- Canonical location `.agents/skills/`; `.claude/skills` links to it. Never maintain two copies.

## Content rules

- Skills are execution guides. They never redefine rules from `AGENTS.md` or ADRs; they link to
  them.
- English only. Concrete steps, checklists and commands — no generic advice.
- Only reference commands and paths that exist. When a skill depends on tooling from a later
  phase, say so explicitly and update the skill when the tooling lands.
- Catalogue skills must be generic: no Elyvan product names, internal URLs or private packages.
- Catalogue skills are tiered: stack (auto-installed per template), process (opt-in). Elyvan
  platform skills (`elyvan-*` in `product-factory`) are not ported.
