---
"@elyvan-platform/cli": minor
"@elyvan-platform/create": minor
---

Adds the `docker` capability: a multi-stage Dockerfile for Fastify, Next.js and Astro apps, built
from the project root (monorepo builds install only the app and its workspace dependencies), and a
root `.dockerignore`. Also fixes `elyvan create` and `elyvan add` failing to install in CI
environments, where pnpm freezes the lockfile by default.
