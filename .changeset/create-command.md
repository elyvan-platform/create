---
"@elyvan-platform/cli": minor
"@elyvan-platform/create": minor
---

`elyvan create` (and `pnpm create @elyvan-platform`) now generates projects: Fastify and Next.js
apps, as a single app or in a pnpm + Turborepo monorepo with catalogs and a shared config package.
Every app gets a Zod-validated environment with a generated `.env.example`, `/health`, `/ready` and
`/version`, and uniform `dev`, `build`, `check`, `typecheck` and `test` scripts; `--with vitest`
adds unit tests. Interactive by default, fully scriptable with flags, `--yes`, `--dry-run` and
`--json`. `elyvan list` now shows the bundled templates and blocks.
