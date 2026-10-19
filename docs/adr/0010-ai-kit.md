# ADR 0010 — AI kit: catalogue, generation and the `ai` manifest section

- **Status:** Proposed
- **Date:** 2026-10-19

## Context

Phase 2 distributes AI development tooling to generated projects (discovery §2.8): governance
levels `none` / `standard` / `full`, adapters for Claude Code, Codex and GitHub Copilot, a skills
catalogue in the open Agent Skills format, and prompts that produce both document templates and
agent commands. ADR 0003 reserved the `ai` section of `elyvan.json` for this phase; ADR 0002
reserved `skills` in `block.json`. Confirmed in official documentation (2026-10-18): Codex and
Copilot read `AGENTS.md` and `.agents/skills/`; Claude Code reads `.claude/skills/` and reads
`AGENTS.md` only when there is no `CLAUDE.md` (a `CLAUDE.md` can import it with `@AGENTS.md`);
`.claude/commands/*.md` (`description`, `argument-hint`, `$ARGUMENTS`) and
`.github/prompts/*.prompt.md` (`description`, `argument-hint`, `agent`) are the command formats;
`npx skills add` discovers `skills/<name>/SKILL.md` under the source it is given.

## Options considered

| Topic | Chosen | Alternatives rejected |
|---|---|---|
| Catalogue location | `ai-kit/skills/<name>/SKILL.md`, listed with a tier in `ai-kit/kit.json` | Repository `skills/` root (mixes with this repo's own `.agents/skills`) |
| Which stack skills a project gets | Declared by the units it uses (`skills` in `template.json` and `block.json`) | A separate mapping table (a second source) |
| Claude Code skills | `.claude/skills` symlink to `.agents/skills` | Copies (drift between agents) |
| Prompts | One Markdown file per prompt: frontmatter, agent instructions, `<!-- template -->`, document template | Separate files for templates and commands (two sources) |
| Skills index | Agents discover skills from `.agents/skills/*/SKILL.md`; `AGENTS.md` does not list them | A list in `AGENTS.md` (stale after `elyvan skills add/remove`) |

## Decision

1. **Catalogue** (`ai-kit/`, bundled into the CLI like `templates/`): `kit.json` maps every skill
   to `stack` or `process`; `skills/`, `prompts/`, `instructions/` (per-area rule templates) and
   `governance/<level>/` (files per level). A repository test keeps `kit.json`, the skill folders,
   their frontmatter and the units' `skills` consistent. External installation:
   `npx skills add <repository>/tree/main/ai-kit` (or a local path to `ai-kit`).
2. **Unit manifests** gain `skills` (template manifests; enabled in block manifests): catalogue
   skills that apply wherever the unit is used. Stack skills must be referenced by a unit; process
   skills must not.
3. **Levels.** `none`: nothing. `standard`: `AGENTS.md`, `lessons.md`, per-area instructions
   (`.github/instructions/`), the pull request template, stack skills, and the selected agents'
   adapters. `full`: standard + every process skill, `journal.md`, change reports with
   `scripts/validate-change-reports.ts` (`pnpm changes:check`), `docs/products/` with an approval
   file, and readiness gates.
4. **Agents** (default: all three). Claude Code: `CLAUDE.md` (`@AGENTS.md` import),
   `.claude/skills` symlink, `.claude/commands/<prompt>.md`. Copilot:
   `.github/copilot-instructions.md`, `.github/prompts/<prompt>.prompt.md`. Codex: nothing beyond
   `AGENTS.md` and `.agents/skills`.
5. **`elyvan.json` `ai` section** (schema version 1, previously `null` only):
   `{ "level", "agents", "skills", "prompts" }`, or `null` when the kit was never initialised.
6. **Commands.** `create --ai <level>` (default `standard`; asked by the wizard); `ai init` on an
   existing project (refuses when the kit is already set at `standard` or `full`; re-levelling is
   `ai sync`, Phase 5);
   `skills list|add|update|remove` (update and remove ask for confirmation or `--yes`, since they
   change existing files); `new <prompt> <title>` writes the document (or prints it, for `pr`).
   The generated project never needs the CLI: agent commands embed their templates.
7. **Existing projects.** Commands that change an existing project create files exclusively,
   edit `package.json` only to add scripts (a different command under the same name is a
   conflict), and rewrite `elyvan.json`; JSON is written in the Biome format.

## Consequences

- Positive: one catalogue serves `create`, `ai init`, `skills add` and `npx skills add`; skills
  follow the units, so new templates and blocks bring their skills with them.
- Negative: `skills update` overwrites local edits to catalogue skills (it lists them and asks
  first); symlinks need Developer Mode or Git's symlink support on Windows.
- Follow-ups: `ai sync` (Phase 5) for level and agent changes; stack skills for blocks added in
  Phase 3.
