---
"@elyvan-platform/cli": minor
"@elyvan-platform/create": minor
---

Adds the `sentry` capability for Fastify apps: Sentry is preloaded before the app starts (so it can
instrument Fastify) and stays inactive until `SENTRY_DSN` is set. Fastify apps gain a generated
`src/instrument.ts`, preloaded by `dev` and `start`, that imports every module in
`src/instrument/`.
