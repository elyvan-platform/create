---
"@elyvan-platform/cli": minor
---

New `worker` app template (ADR 0031): a background service on Fastify with only `/health`,
`/ready` and `/version`, for use with `jobs`, `database` and the other server blocks without
public routes.
