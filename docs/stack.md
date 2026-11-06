# Stack

> Status: Proposed (ADR 0024)
> Last reviewed: 2026-11-06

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
| Mobile | Expo (React Native) | Block |

## Client

| Concern | Choice | Status |
|---|---|---|
| Web UI | shadcn/ui (components copied into the project, Radix) | Planned — replaces CSS Modules (ADR 0012) |
| Styling, web and native | Tailwind (NativeWind on Expo) | Planned |
| Server state | TanStack Query | Planned |
| Client state | Zustand, only when state is truly client-side and shared | Planned |
| Forms | React Hook Form with Zod resolvers | Planned |
| Component tests | Testing Library | Planned |

## Shared models and validation

- Zod schemas live in the shared `domain` package and are used by **both** client and server:
  the form validates with the same schema the API validates the request with.
- The API's inferred types are the clients' types; never redeclare a payload by hand.

Status: Block (`domain`); the form and API wiring is Planned.

## Server and data

| Concern | Choice | Status |
|---|---|---|
| Validation | Zod | Block |
| Database | PostgreSQL, Drizzle ORM | Block |
| Auth | Better Auth | Block |
| Tenancy, permissions, audit | Better Auth organizations, permission codes, audit block | Block |
| Rate limit | `@fastify/rate-limit` | Block |
| Jobs | pg-boss | Block — see open question |
| Cache and queues | Redis | Planned |
| Email | Resend (production), Mailpit (development) | Block |
| API documentation | Swagger / OpenAPI from the route schemas | Planned |

## Infrastructure

| Concern | Choice | Status |
|---|---|---|
| Deploy | Railway (one service per app, from its Dockerfile) | Block |
| Object storage | Cloudflare R2 (S3-compatible) | Block (S3/R2); R2 as the default is Planned |
| Backups | Cloudflare (R2) | Planned |
| Observability | Sentry | Block |
| CI | GitHub Actions | Block |
| Browser E2E, unit tests | Playwright, Vitest | Block |

## Open questions

1. **Jobs on Redis?** Jobs run on PostgreSQL with pg-boss (ADR 0020). With Redis in the stack,
   decide whether queues move to it (e.g. BullMQ) or Redis is limited to cache and rate limits.
2. **Backup scope.** What is backed up to Cloudflare (database dumps, object storage), how often,
   and how restores are tested.
3. **NativeWind** version support for the Expo version pinned in `versions/`.
