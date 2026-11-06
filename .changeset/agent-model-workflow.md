---
"@elyvan-platform/cli": patch
---

Generated agent instructions now require planning each task with the latest Opus (Claude) or Astra (OpenAI), implementing with the latest Sonnet or Sol, and committing every task.

Existing projects: run `elyvan ai sync --dry-run` to see the outdated AI kit files, then `elyvan ai sync --overwrite` to update them (this replaces the whole file, so local edits to `AGENTS.md`, `CLAUDE.md` and the other kit files are lost). `elyvan doctor` now warns when kit files are missing or outdated.

Generated `AGENTS.md` also carries the default stack (shadcn/ui, Tailwind, TanStack Query, Zustand, React Hook Form with shared Zod models, Testing Library, Swagger, Redis, Railway, Cloudflare R2 and backups, Sentry). Pieces marked "planned" have no block yet.
