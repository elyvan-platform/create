---
"@elyvan-platform/cli": minor
"@elyvan-platform/create": minor
---

Adds the AI development kit. `elyvan create` now sets it up by default (`--ai none|standard|full`):
`AGENTS.md` with adapters for Claude Code (`CLAUDE.md`, `.claude/skills`, `.claude/commands`),
Codex and GitHub Copilot (`.github/copilot-instructions.md`, `.github/prompts`), per-area
instructions, `lessons.md` and the stack skills of the project's templates; `full` adds process
skills, a journal, change reports with `pnpm changes:check`, product approval and readiness gates.
New commands: `elyvan ai init`, `elyvan skills list|add|update|remove` and
`elyvan new <spec|plan|framing|adr|pr|readiness> <title>`. The skills catalogue is also installable
with `npx skills add`.
