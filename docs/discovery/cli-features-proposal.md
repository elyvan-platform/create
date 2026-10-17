# Elyvan CLI — Discovery e proposta de funcionalidades

> Status: Draft — para afinação antes do plano de implementação
> Data: 2026-10-17
> Fonte analisada: `luso-ai/product-factory` (monorepo Elyvan, v1.9.0)

## 1. Objectivo

Disponibilizar um CLI que **centralize e simplifique** o trabalho recorrente da Elyvan:

1. criar projectos TypeScript (app única ou monorepo) com Next.js, Astro, Vite + React, Fastify, etc.;
2. distribuir e manter utilitários de desenvolvimento com AI (skills, prompts, instruções de agentes, templates de documentos);
3. no futuro, evoluir projectos já criados (adicionar apps, packages, capabilities; diagnosticar drift).

## 2. O que o `product-factory` já tem e que é reutilizável

### 2.1 Stack e versões de referência

| Área | Usado no product-factory | Notas |
|---|---|---|
| Gestor de pacotes | pnpm 11 + workspaces (`apps/*`, `packages/*`) | `allowBuilds`, `minimumReleaseAgeExclude` |
| Orquestração | Turborepo 2 (`build`, `dev`, `test`, `typecheck`, `check`) | |
| Lint/format | Biome 2.4 (tabs, `lineWidth: 100`, aspas duplas, trailing commas) — nunca ESLint/Prettier | |
| TypeScript | raiz 6.0, template mobile 5.8 | **inconsistência a decidir** |
| Configs TS | `packages/config`: `tsconfig.{base,node,nextjs,astro,package,react-native}.json` | base directa para os templates |
| Web app | Next.js 16, React 19.2, Tailwind 4, next-auth 5 beta, next-themes | |
| Site | Astro 6, `@astrojs/node`, `@astrojs/react`, Tailwind 4 | |
| API | Fastify 5 + cors, helmet, jwt, rate-limit, multipart; Zod 4; `env.ts` validado; plugins `request-id`, `request-logging` | |
| Mobile | Expo 55, RN 0.83, Expo Router (`templates/mobile-app`) | |
| Dados | PostgreSQL + Drizzle 0.45 (drizzle-kit como único fluxo de migrations — LES-013) | |
| Testes | Vitest (3 no web/site, 4 na API — **inconsistência**), Playwright 1.58 | |
| Observabilidade | Sentry 10 (node, nextjs, astro, react-native) | |
| Deploy | Railway (`.railway/`, `scripts/railway-config.mjs`) | |
| CI | GitHub Actions (`ci.yml`, deploy preview) | |

**Não existe hoje nenhuma app Vite + React** no product-factory: esse template não tem referência validada e terá de ser desenhado de raiz.

### 2.2 Packages candidatos a "capabilities"

| Package | Reutilizável fora da Elyvan? | Observação |
|---|---|---|
| `config` | Sim | tsconfigs por contexto |
| `api-client` | Sim | núcleo HTTP universal (request-id, refresh single-flight, erros tipados), sem deps |
| `observability` | Sim, com limpeza | |
| `storage` | Sim | S3/R2 (`@aws-sdk/client-s3`) |
| `email` | Sim | Resend |
| `mobile-auth`, `mobile-ui` | Sim, com limpeza | SecureStore, refresh-on-401, componentes RN |
| `utils`, `types` | Parcial | verificar conteúdo específico de produto |
| `auth`, `tenancy`, `db`, `modules`, `products`, `domain`, `*-domain` | **Não directamente** | acoplados ao modelo Elyvan (platformRole, tenants, schema, produtos) |

### 2.3 Kit de desenvolvimento com AI (o activo mais diferenciador)

- `AGENTS.md` como fonte canónica + **adaptadores finos** por ferramenta: `CLAUDE.md`, `.github/copilot-instructions.md`, `.clinerules/elyvan.md`, `.roo/rules/elyvan.md`.
- `.github/instructions/*.instructions.md` — regras técnicas por área (typescript, react, tailwind, biome, commits, apps-api, …).
- `.github/agents/*.agent.md` — perfis `planner` e `developer`.
- `.agents/skills/*/SKILL.md` (22 skills):
  - **stack**: `astro-site`, `fastify-api`, `nextjs-app`, `database`, `auth-jwt`, `testing`, `project-setup` (com `references/`);
  - **processo/review gates**: `framing-review`, `product-spec-review`, `product-plan-review`, `technical-review-continuous`, `mvp-readiness-check`, `staging-readiness-check`, `post-launch-feedback-review`;
  - **específicas da plataforma**: `elyvan-context-router`, `elyvan-delta-executor`, `elyvan-validation-router`, `elyvan-delivery-validation`, … (não portáveis tal como estão).
- `.ai/templates/*.template.md` (12): framing one-pager, feature spec, product plan, technical plan, execution plan, PR description, staging/MVP/launch readiness, feedback review, repo task.
- Memória operacional: `lessons.md` (LES-001…018), `journal.md`, Change Reports (`docs/reports/changes/<YYYY>/<data>-<area>-<slug>/{prompt,report}.md`) + validador `scripts/validate-change-reports.ts`.
- Metadados documentais (`Document Class`, `Status`, `Last reviewed`) + `scripts/check-doc-classification.mjs`.
- `scripts/setup-copilot.sh` — symlinks de agents/instructions/skills para os directórios user-level do VS Code/Copilot.
- Estrutura de produto: `docs/products/<slug>/{approval.md, execution-prompt.md, implementation/{journal,lessons}.md}`.

### 2.4 Mecanismo de templates actual

`templates/mobile-app` é copiado **à mão** com placeholders `{{APP_SLUG}}`, `{{APP_NAME}}`, `{{BUNDLE_IDENTIFIER}}`, … — exactamente o tipo de trabalho que o CLI deve automatizar.

## 3. Referências externas (prior art)

- **create-t3-app** — "installers" modulares por opção; templates base + ficheiros extra por combinação.
- **create-better-t-stack** — matriz grande de stacks, `add` para addons em projectos existentes, modo JSON/MCP para agentes.
- **shadcn CLI / registry** — itens descritos em JSON (ficheiros + deps + dependências entre itens) servidos por um registry; bom modelo para capabilities e skills.
- **Vercel `skills` CLI (`npx skills add owner/repo`)** — instalador aberto de Agent Skills para Claude Code, Codex, Cursor, etc. (`list`, `update`, `remove`, `-a <agent>`, `-g`). Convém **ser compatível com este formato** em vez de inventar outro.
- **Turborepo `turbo gen` / Nx generators** — geração dentro de monorepos (Nx é pesado demais para o objectivo "minimal").

## 4. Funcionalidades propostas

Convenção: **[MVP]** primeira versão, **[v2]** seguinte, **[Later]** depende de validação.

### A. Criação de projectos — `pnpm create elyvan` / `elyvan create`

| # | Funcionalidade | Fase |
|---|---|---|
| A1 | Wizard interactivo (nome, tipo: app única / monorepo, template(s), opções) | MVP |
| A2 | Modo não-interactivo: flags + `--yes` + `--preset <nome>` (scriptável e usável por agentes) | MVP |
| A3 | Templates base: `nextjs`, `astro`, `react-vite`, `fastify`, `library` (package TS publicável) | MVP |
| A4 | Monorepo pnpm + Turborepo com N apps + `packages/config` partilhado | MVP |
| A5 | Camada comum a todos: TS strict, Biome (config Elyvan), Vitest, `.editorconfig`, `.nvmrc`/`engines`, `.gitignore`, README, scripts uniformes (`dev`, `build`, `check`, `typecheck`, `test`) | MVP |
| A6 | Opções: Tailwind 4 (+ shadcn/ui no Next/Vite), `git init`, instalar dependências, primeiro commit | MVP |
| A7 | Manifesto `elyvan.json` no projecto gerado (versão do CLI, templates, capabilities) — base para `add`, `doctor` e upgrades | MVP |
| A8 | Presets: `website` (Astro), `webapp` (Next), `spa` (Vite+React), `api` (Fastify), `fullstack` (Next + Fastify + package de contratos Zod) | MVP / v2 |
| A9 | `expo` (React Native) a partir de `templates/mobile-app`, sem dependências `@elyvan/*` | v2 |
| A10 | Templates remotos (`--template github:org/repo`) | Later |

### B. Evoluir projectos existentes — `elyvan add`

| # | Funcionalidade | Fase |
|---|---|---|
| B1 | `elyvan add app <template>` num monorepo (actualiza workspace, turbo, tsconfig) | v2 |
| B2 | `elyvan add package <tipo>` (`domain` RN-safe com Zod, `ui`, `config`, `library`) | v2 |
| B3 | `elyvan add <capability>` — tooling: `playwright`, `docker` (compose + Postgres), `ci` (GitHub Actions), `sentry`, `database` (Drizzle + Postgres + drizzle-kit) | v2 |
| B4 | Capabilities de domínio: `api-client`, `email`, `storage`, `auth`, `tenancy`, `permissions` | Later (exigem extracção/limpeza do product-factory) |
| B5 | `elyvan add deploy railway` | Later |

### C. Kit AI — `elyvan ai …` e `elyvan skills …`

| # | Funcionalidade | Fase |
|---|---|---|
| C1 | `elyvan ai init` — gera `AGENTS.md` canónico + adaptadores finos escolhidos (Claude Code, Copilot, Codex, Cursor, Cline, Roo) adaptados ao stack do projecto | MVP |
| C2 | `elyvan skills list / add / remove / update` — catálogo Elyvan (stack + processo), formato `SKILL.md` compatível com o ecossistema Agent Skills; instala em `.agents/skills` e/ou `.claude/skills` conforme o agente | MVP |
| C3 | `elyvan prompt new <template>` — cria documentos a partir de `.ai/templates` (framing, spec, plan, PR, readiness…) | MVP |
| C4 | Instruções por área (`.github/instructions/*.instructions.md`) geradas conforme os templates presentes | MVP |
| C5 | `elyvan ai sync` — regenera adaptadores quando `AGENTS.md` muda; detecta drift | v2 |
| C6 | Kit de governança opcional: `lessons.md`, `journal.md`, Change Reports (`elyvan report new`, `elyvan report validate`) | v2 |
| C7 | `elyvan ai install --global` — equivalente cross-tool do `setup-copilot.sh` (skills/agents user-level) | v2 |
| C8 | Slash commands / prompt files (`.claude/commands`, `.github/prompts/*.prompt.md`) para fluxos recorrentes | v2 |
| C9 | Catálogo de skills num repo separado (versionado independentemente do CLI) | Later |

### D. Utilitários e diagnóstico

| # | Funcionalidade | Fase |
|---|---|---|
| D1 | `elyvan info` — versão do CLI, templates, ambiente | MVP |
| D2 | `elyvan templates` / `elyvan list` — templates, presets, capabilities, skills | MVP |
| D3 | `elyvan doctor` — Node/pnpm, configs Biome/TS vs baseline Elyvan, scripts em falta, manifesto | v2 |
| D4 | `elyvan product new <slug>` — estrutura `docs/products/<slug>/` (approval, execution-prompt, implementation/) | v2 (se o fluxo de produto for para fora da plataforma) |
| D5 | `elyvan upgrade` — aplicar alterações de templates a projectos existentes | Later |
| D6 | Saída `--json` em todos os comandos (uso por agentes/CI) | MVP |

### E. Qualidade do próprio CLI

- Testes E2E de geração por template/preset em matriz CI: gerar → instalar → `check` → `typecheck` → `test` → `build` → smoke runtime (alinhado com "Project Validation" do README).
- Projectos gerados **100% independentes**: nenhuma dependência de `@elyvan/*` nem do repo do CLI.
- Versões das dependências fixadas por release do CLI e testadas em conjunto.

## 5. Proposta de abordagem técnica (para validar no plano)

- **Distribuição**: um package `create-elyvan` (para `pnpm create elyvan`) e um bin `elyvan` (mesmo package ou `@elyvan/cli`).
- **Templates**: pastas estáticas por template + *overlays* por capability, renderização simples de placeholders; sem AST/codemods no MVP excepto para editar JSON (`package.json`, `turbo.json`, `tsconfig`).
- **Capabilities/skills**: descritas por manifesto (ficheiros, dependências, requisitos, templates suportados) — modelo inspirado no registry do shadcn.
- **Implementação**: Node ≥ 22, TypeScript, `@clack/prompts` (UX), `citty` ou `commander` (comandos), bundle com `tsdown`, Vitest.

## 6. Questões em aberto

Ver secção correspondente na conversa / issue de discovery. Resumo:

1. Público-alvo: interno Elyvan, open-source público, ou ambos?
2. Nome/distribuição: `create-elyvan` + `elyvan`? npm público ou registry privado? Licença?
3. Idioma de templates, skills e docs gerados: PT, EN ou ambos?
4. Gestores de pacotes: só pnpm ou também npm/bun?
5. Lista final de templates MVP (o "etc."): Hono? library? Node CLI? Expo no MVP?
6. Versões: seguir o product-factory (TS 6? Vitest 4?) ou "latest estável" testado?
7. Governança AI (change reports, journal, lessons, approval) — default ou opt-in?
8. Agentes AI alvo prioritários?
9. "Prompts": templates de documentos, slash commands, ou ambos?
10. O product-factory passa a consumir o CLI (ex.: `elyvan add app expo` em vez de copiar `templates/mobile-app`)?
11. Capabilities de auth/tenancy: entram no roadmap próximo ou ficam para depois?
12. Deploy (Railway) entra no scope?
