# Stack

> Status: Current (ADR 0024)
> Last reviewed: 2026-12-08

The default stack of every project Elyvan Create generates, and of the agents that work on it.
**Use these pieces. Deviate only when something is clearly better for the problem at hand, and
record why** (an ADR in this repository; a note in the final report in a generated project).

Status column: **Block** = the CLI generates it today; **Planned** = chosen, no block yet — when a
task needs it, use this choice and wire it by hand until the block exists.

## Foundation

| Concern | Choice | Status |
|---|---|---|
| Runtime, package manager | Node 24 LTS, pnpm (catalog) | Block |
| Language | TypeScript strict, erasable syntax only | Block |
| Lint and format | Biome | Block |
| Monorepo | Turborepo | Block |
| Containers | Docker | Block |

## Applications

| App | Choice | Status |
|---|---|---|
| Web | Next.js | Block |
| Site | Astro | Block |
| API | Fastify | Block |
| Worker (no public routes) | Fastify (`worker` template) | Block |
| Mobile | Expo (React Native) | Block |

## Client

| Concern | Choice | Status |
|---|---|---|
| Web UI | shadcn/ui (components copied into the project, Radix) | Block (`ui`; shadcn CLI not configured) |
| Styling, web | Tailwind v4 | Block (`tailwind`, Next.js) |
| Styling, native | NativeWind | Planned |
| Server state | TanStack Query | Block (`query`; Next.js and Expo, monorepo) |
| Client state | Zustand, only when state is truly client-side and shared | Planned |
| Forms | React Hook Form with Zod resolvers | Block (`forms`; Next.js and Expo, monorepo) |
| Component tests | Testing Library | Planned |

## Shared models and validation

- Zod schemas live in the shared `domain` package and are used by **both** client and server:
  the form validates with the same schema the API validates the request with.
- The API's inferred types are the clients' types; never redeclare a payload by hand.

Status: Block (`domain`, and `forms` on the client); validating API requests with the `domain`
schemas is wired by hand.

## Server and data

| Concern | Choice | Status |
|---|---|---|
| Validation | Zod | Block |
| Database | PostgreSQL, Drizzle ORM | Block |
| Auth | Better Auth | Block |
| Tenancy, permissions, audit | Better Auth organizations, permission codes, audit block | Block |
| Rate limit | `@fastify/rate-limit` | Block |
| Jobs | pg-boss (PostgreSQL); Redis is not used for jobs | Block |
| Cache | Redis (cache only, not jobs or queues) | Planned |
| Email | Resend (production), Mailpit (development) | Block |
| MCP server | `@modelcontextprotocol/server`, Better Auth as OAuth server (ADR 0029) | Block |
| API documentation | Swagger / OpenAPI from the route schemas | Planned |

## Infrastructure

| Concern | Choice | Status |
|---|---|---|
| Deploy | Railway (one service per app, from its Dockerfile) | Block |
| Deploy, free tier | Cloudflare Workers for Next.js and Astro without a database (ADR 0028) | Block |
| Object storage | Cloudflare R2 (S3-compatible) | Block (S3/R2); R2 as the default is Planned |
| Backups | Cloudflare R2, see [Backups](#backups) | Planned |
| Observability | Sentry | Block |
| CI | GitHub Actions | Block |
| Browser E2E, unit tests | Playwright, Vitest | Block |

## Backups

Policy (validated by the product owner on 2026-11-06; the numbers are defaults a project may tighten):

| Aspect | Proposal |
|---|---|
| What | PostgreSQL logical dump (`pg_dump`, custom format); object storage is already durable on R2 |
| Where | A dedicated R2 bucket, separate from application data, with its own credentials (write-only for the job) |
| When | Daily, off-peak, run as a pg-boss scheduled job |
| Retention | 7 daily, 4 weekly, 6 monthly, enforced with R2 lifecycle rules |
| Protection | Encrypt before upload; credentials only in the environment, never in the repository |
| Target | RPO 24 h, RTO a few hours; tighten with point-in-time recovery if a product needs it |
| Restore test | Restore the latest dump into a scratch database monthly, and after any schema-changing release |
| Alerting | A failed or missing backup reports to Sentry |

## Decisions

- Jobs stay on PostgreSQL with pg-boss (ADR 0020). Redis is for cache only.
- NativeWind is the native styling layer. Its compatibility with the Expo version pinned in
  `versions/` is confirmed when the block is built.
- Object storage is Cloudflare R2.
