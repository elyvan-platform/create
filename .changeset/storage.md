---
"@elyvan-platform/cli": minor
"@elyvan-platform/create": minor
---

Adds the `storage` block for Fastify apps: `app.storage` on any S3-compatible service (AWS S3,
Cloudflare R2) with signed upload and download URLs and a readiness check, RustFS in development,
`pnpm storage:setup` to create the bucket, and integration tests.
