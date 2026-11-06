---
"@elyvan-platform/cli": patch
---

Generated agent instructions now require planning each task with the latest Opus (Claude) or Astra (OpenAI), implementing with the latest Sonnet or Sol, and committing every task.

Existing projects: run `elyvan ai sync --dry-run` to see the outdated AI kit files, then `elyvan ai sync --overwrite` to update them (this replaces the whole file, so local edits to `AGENTS.md`, `CLAUDE.md` and the other kit files are lost). `elyvan doctor` now warns when kit files are missing or outdated.
