# Elyvan Create

**Build faster. Start with a proven foundation.**

Elyvan Create is an opinionated, TypeScript-first CLI and project scaffolding toolkit for building modern web, mobile, backend, and full-stack applications.

Built on the engineering experience and reusable foundations of [Elyvan](https://elyvan.pt), it helps developers start new projects with consistent architecture, reliable tooling, and proven implementation patterns — without rebuilding the same infrastructure every time.

> **Project status: Planning / Early Development**
>
> The templates, capabilities, and CLI commands described below represent the intended direction of the project. Availability will evolve incrementally.

---

## Why Elyvan Create?

Starting a new project should not mean solving authentication, API integration, database configuration, development tooling, and project architecture from scratch.

Elyvan Create aims to eliminate repetitive setup work by providing:

- **Production-minded foundations** — proven patterns for authentication, security, data access, and application architecture.
- **Minimal starting points** — clean applications with only the essential structure and a simple working example.
- **Composable capabilities** — add only the functionality your project needs.
- **Consistent engineering standards** — TypeScript, validation, testing, formatting, and maintainable architecture.
- **Multi-platform support** — web, mobile, APIs, and full-stack monorepos.
- **Independent generated projects** — generated applications remain fully owned by their developers.

The goal is simple: spend less time configuring infrastructure and more time building products.

## Quick Start

The CLI is private and published to GitHub Packages under the `@elyvan-platform` scope. It
requires Node 24 and pnpm.

1. Create a GitHub personal access token (classic) with the `read:packages` scope — GitHub
   Packages does not accept fine-grained tokens for npm.
2. Point the scope at GitHub Packages in `~/.npmrc`:

   ```ini
   @elyvan-platform:registry=https://npm.pkg.github.com
   //npm.pkg.github.com/:_authToken=${GITHUB_PACKAGES_TOKEN}
   ```

   and export `GITHUB_PACKAGES_TOKEN` in your shell.
3. Run the CLI:

   ```bash
   pnpm create @elyvan-platform        # same as `elyvan create`
   pnpm add -g @elyvan-platform/cli    # installs the `elyvan` command
   elyvan list                         # templates and blocks
   ```

`elyvan create` asks for what it needs, or takes flags (see `elyvan create --help`):

```bash
elyvan create acme --template fastify --with vitest           # single app
elyvan create acme --app api:fastify --app web:nextjs --app mobile:expo --yes   # monorepo
elyvan create acme --yes --dry-run --json                     # plan only, machine-readable
```

For a repository that already exists and is empty (or holds only `.git`, a README or a license),
`elyvan init` sets it up in place: `elyvan.json`, the base of the shape, the AI kit (`AGENTS.md`,
adapters, skills including `elyvan-cli`, `lessons.md`) and supporting docs (`docs/plans`,
`docs/adr`, `docs/development.md`). It never overwrites a file (conflicts are listed and nothing is
written), does not install and does not touch git:

```bash
elyvan init --shape monorepo           # no apps yet: elyvan add app api --template fastify
elyvan init --shape single --template nextjs
```

Every project gets the AI development kit by default (`--ai standard`; `full` adds a journal,
change reports, product approval and readiness gates; `none` skips it): `AGENTS.md` with adapters
for Claude Code, Codex and GitHub Copilot, per-area instructions, `lessons.md` and the stack skills
of its templates.

```bash
elyvan ai init                         # set up the kit in an existing project
elyvan ai sync --level full            # change level or agents; add skills new blocks imply
elyvan skills list                     # catalogue skills, installed and recommended
elyvan skills add spec-review          # add a process skill
elyvan new spec "Checkout flow"        # docs/specs/checkout-flow.md from the template
```

The skills catalogue (`ai-kit/skills`) also installs with `npx skills add`, for example
`npx skills add https://github.com/elyvan-platform/create/tree/main/ai-kit`.

Commands at a glance (`elyvan <command> --help` for options; `--json` and `--dry-run` where they
apply): `create` a project (`init` in an existing empty repository), `add` an app, package or capability, `list` templates and blocks,
`info`, `doctor` (drift), `sync` (engine-owned files), `ai` and `skills` (AI kit), `new` (spec, plan,
framing, ADR, PR, readiness documents). Generated projects carry the `elyvan-cli` skill, which maps
each task to its command so agents use the CLI first and work by hand only when it cannot do the
task.

Evolve a project later, and check it. Always add apps, packages and blocks through the CLI, in
consumer repositories too — never by hand or by copying files from another project; the generated
`AGENTS.md` tells agents the same:

```bash
elyvan add app web --template nextjs   # monorepos
elyvan add app jobs --template worker  # background service without public routes
elyvan add package api-client          # domain, api-client, ui, mobile-ui
elyvan add package billing             # any other name: an empty internal package
elyvan add mcp --app api               # MCP server for Claude and ChatGPT (brings auth and database)
elyvan add database --app api          # vitest, database, docker, railway, cloudflare, ci, sentry, playwright, tailwind
elyvan add permissions --app api       # auth, security, tenancy, permissions (Better Auth)
elyvan add web-auth --app web          # sign-in pages for Next.js; mobile-auth for Expo
elyvan add audit --app api             # append-only audit log in the transaction of each change
elyvan add email --app api             # Resend in production, Mailpit in development
elyvan add storage --app api           # S3 / R2 with signed URLs, RustFS in development
elyvan add github --app api            # also openrouter, telegram (clients and webhooks)
elyvan add query                       # TanStack Query for Next.js and Expo (monorepos)
elyvan add forms                       # React Hook Form with the domain Zod schemas
elyvan add jobs --app api              # background jobs and cron schedules in PostgreSQL
elyvan add rate-limit --app api        # per-IP limits, stricter per-account limits on sign-in
elyvan doctor                          # drift between elyvan.json, files, toolchain and AI kit
elyvan sync                            # regenerate elyvan's own files after upgrading elyvan
```

With `docker`, projects also get `docker-compose.prod.yml` for self-hosting (PostgreSQL, migrations
and every app with a Dockerfile); `docs/development.md` in the project has the steps.

Current status: Phases 1–4 of the [implementation plan](docs/plan/implementation-plan.md) —
Fastify, Next.js, Astro, Expo and worker templates in single-app and monorepo shapes, the AI kit, the
workspace packages, the capabilities above (`database` and `sentry` support Fastify for now;
`playwright` supports Next.js and Astro) and the authentication layers for Fastify: sessions and
platform roles (`auth`), TOTP with step-up (`security`), tenants (`tenancy`) and tenant
permissions (`permissions`), each with integration tests (`pnpm test:integration`), and the
sign-in clients for Next.js (`web-auth`) and Expo (`mobile-auth`).

## Development

```bash
nvm use            # Node 24 (.nvmrc)
pnpm install
pnpm check         # Biome
pnpm build         # packages/cli, then packages/create
pnpm typecheck
pnpm test
pnpm e2e           # generate and validate the PR subset of projects (needs `pnpm build`)
pnpm e2e --subset all
pnpm changeset     # describe every user-facing change
```

Templates live in `templates/`, blocks in `blocks/`, the AI kit in `ai-kit/` and dependency
versions only in `versions/matrix.json`. The E2E harness (`tests/e2e/`) uses whatever `pnpm` is first on `PATH`:
use pnpm 12 installed directly, not a copy an older global pnpm switched to (see `lessons.md`,
LES-009).

Rules for contributors and AI agents: [`AGENTS.md`](AGENTS.md).

## Project Templates

Elyvan Create is designed to support the following templates:

| Template | Technologies | Purpose |
|---|---|---|
| Astro | Astro, TypeScript, Tailwind CSS | Websites, landing pages, and content-driven applications |
| React | React, Vite, TypeScript | Client-side web applications |
| Next.js | Next.js, React, TypeScript | Web applications, dashboards, and backoffices |
| React Native | React Native, Expo, TypeScript | Native mobile applications |
| API | Fastify, TypeScript, Zod | REST APIs and backend services |
| Database | PostgreSQL, Drizzle ORM | Database foundations and migrations |
| Monorepo | pnpm Workspaces, Turborepo | Multi-application workspaces |
| Full-stack | Next.js, Fastify, PostgreSQL | Integrated web applications |
| SaaS | Astro, Next.js, Fastify, PostgreSQL | Multi-tenant SaaS foundations |
| Universal | Astro, Next.js, Expo, Fastify | Web, mobile, and backend applications |

Templates are intended to be minimal, functional, and independent.

### Minimal by Default

Generated applications should contain only what is necessary to start building.

**Frontend applications**

- A single, clean welcome page or screen.
- Basic styling and application identity.
- A small working example.
- Essential configuration and development tooling.

**Backend applications**

- Health endpoint.
- Readiness endpoint.
- Application version endpoint.
- Structured error handling.
- Environment validation.
- Essential tests.

**Full-stack applications**

- Minimal frontend applications.
- A functional API.
- Shared contracts where appropriate.
- Optional authentication and database integration.
- Basic end-to-end connectivity.

No unnecessary dashboards, fictional business data, sample products, or unused application modules.

## Composable Capabilities

Beyond templates, Elyvan Create aims to provide reusable capabilities that can be included according to project requirements.

| Capability | Planned scope |
|---|---|
| Authentication | Better Auth sessions, platform roles, logout and immediate revocation |
| Web Authentication | Sign-in pages and a same-origin proxy to the API (Next.js) |
| Mobile Authentication | Expo SecureStore, bearer sessions and session recovery |
| API Client | Shared HTTP transport, typed errors, request IDs and controlled refresh |
| Database | PostgreSQL, Drizzle ORM, migrations and seeds |
| Multi-tenancy | Tenant context, isolation and access boundaries |
| Permissions | Authorization policies, roles and permission guards |
| Security | MFA, step-up authentication and security foundations |
| Email | Transactional email and provider integration |
| Object Storage | S3-compatible storage and Cloudflare R2 integration |
| Observability | Structured logging, error monitoring and Sentry integration |
| AI Integration | LLM providers, configuration and usage governance |
| UI Foundations | Reusable frontend patterns and accessible components |
| Testing | Vitest, integration testing and Playwright |
| CI/CD | GitHub Actions, validation workflows and build pipelines |
| AI Development | Agent instructions, engineering guidelines and reusable lessons |

Capabilities should declare their dependencies and supported project types.

Not every capability belongs in every project.

## Technology Stack

Elyvan Create builds on technologies already used within the Elyvan engineering ecosystem.

**Core**

- TypeScript
- Node.js
- pnpm
- Turborepo
- Zod
- Biome

**Web**

- React
- Vite
- Next.js
- Astro
- Tailwind CSS
- shadcn/ui

**Mobile**

- React Native
- Expo
- Expo Router
- Expo SecureStore

**Backend & Data**

- Fastify
- PostgreSQL
- Drizzle ORM

**Testing & Operations**

- Vitest
- Playwright
- GitHub Actions
- Sentry

Technology versions and compatibility will be managed through tested template configurations.

## Planned CLI Commands

The initial focus is project generation.

Future commands may include:

```bash
# Create a new project
elyvan create

# Inspect project configuration and environment
elyvan doctor

# Display generator and template information
elyvan info

# Inspect available templates
elyvan templates
```

A project upgrade workflow may be introduced later, once versioning and migration requirements are established.

## Architecture

The toolkit is planned around four fundamental building blocks.

```text
Elyvan Create
│
├── CLI Engine
│   ├── Interactive prompts
│   ├── Template resolution
│   ├── Capability dependencies
│   ├── Project generation
│   └── Validation
│
├── Templates
│   ├── Astro
│   ├── React
│   ├── Next.js
│   ├── React Native / Expo
│   ├── Fastify
│   └── Monorepo
│
├── Capabilities
│   ├── Authentication
│   ├── Database
│   ├── API Client
│   ├── Security
│   ├── Observability
│   ├── Storage
│   ├── Email
│   └── AI
│
└── Presets
    ├── Website
    ├── Web Application
    ├── Mobile Application
    ├── API
    ├── Full-stack
    ├── SaaS
    └── Universal
```

The architecture should favour composition over duplicated templates.

Shared implementations should remain consistent across supported project types.

## Engineering Principles

### 1. Minimal by Default

Generate only what the selected project requires.

### 2. Production-minded by Design

Use robust architectural foundations without shipping unnecessary product features or infrastructure.

### 3. Reuse Proven Solutions

Prioritise patterns already validated through real applications, tests, and operational experience.

### 4. Avoid Premature Complexity

Do not introduce dependencies, abstraction layers, or architectural components without a clear purpose.

### 5. Secure Foundations

Authentication, authorization, session management, and sensitive operations must follow explicit security boundaries.

### 6. Independent Projects

Generated projects must not require the generator repository or Elyvan's internal infrastructure to function.

### 7. Developer Ownership

Generated code belongs to the project. Developers remain free to modify, extend, or replace its components.

### 8. Learn from Real Projects

Recurring engineering problems and validated solutions should inform future improvements to templates and capabilities.

## Project Validation

Each supported template should be validated through automated generation and quality checks.

The intended validation process includes:

1. Generate a project from a supported template.
2. Install its dependencies.
3. Validate TypeScript.
4. Run linting and formatting checks.
5. Execute relevant tests.
6. Build the application.
7. Verify essential runtime behaviour.

Additional capabilities require corresponding validation.

Authentication, database migrations, and multi-tenancy must receive deeper integration and security testing.

A successful generation is not sufficient evidence that the resulting application works correctly.

## Roadmap

### Phase 0 — Foundation Discovery

- Audit reusable technologies and patterns from the Elyvan platform.
- Identify reusable components and product-specific dependencies.
- Define template and capability contracts.
- Establish compatibility and validation requirements.

### Phase 1 — CLI & Core Templates

- CLI foundation.
- Interactive project creation.
- Astro, React, Next.js, Expo and Fastify templates.
- Database and monorepo foundations.
- Minimal application examples.
- Automated generation tests.

### Phase 2 — Core Capabilities

- Authentication foundations.
- Shared API client.
- Database integration.
- Email foundations.
- Security and tenancy capabilities.

### Phase 3 — Advanced Capabilities

- Observability and monitoring.
- Object storage.
- AI integration.
- Advanced validation.
- CLI diagnostics.
- Expanded presets and developer tooling.

### Phase 4 — Ecosystem Evolution

- Template versioning.
- Compatibility management.
- Reusable package distribution where justified.
- Project upgrade tooling.
- Documentation and contributor workflows.

The roadmap is indicative and may evolve based on implementation findings and real project needs.

## Relationship with the Elyvan Platform

Elyvan Create is inspired by the engineering foundations developed within the Elyvan product ecosystem.

It is, however, a separate project with a distinct responsibility.

**Elyvan Platform** builds and operates digital products.

**Elyvan Create** provides reusable foundations for starting new ones.

It does not aim to replicate Elyvan's internal products, commercial systems, business domains, or operational data.

Instead, it extracts and adapts reusable architectural patterns into clean, independent project starters.

## Contributing

Contribution guidelines will be introduced as the project evolves.

The initial priority is establishing stable templates, capability boundaries, automated validation, and clear documentation.

## License

Proprietary — see [`LICENSE`](LICENSE). Projects generated with Elyvan Create belong to their
authors.

---

**Built by [Elyvan](https://elyvan.pt) — AI Product Studio.**

*Start clean. Build confidently. Ship faster.*
