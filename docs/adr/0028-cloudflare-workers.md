# ADR 0028 — Cloudflare Workers and per-template block contributions

- **Status:** Proposed
- **Date:** 2026-12-08

## Context

Projects should deploy to Cloudflare as they do to Railway. The owner's priority is that it costs
nothing, mostly for static sites; server code may run on Workers within the free plan; apps with a
database are out of scope for now. Cloudflare Containers would reuse the Dockerfiles but needs a
paid plan.

## Decision

1. **An app block, `cloudflare`, for Astro and Next.js**, deploying to Workers. No Docker.
2. **Astro** builds with `@astrojs/cloudflare` through a second config, `astro.config.cloudflare.ts`,
   derived from `astro.config.ts`. Pages are prerendered into static assets; `/health`, `/ready`
   and `/version` stay on the Worker. Sessions and the Images binding are off, as both would add
   resources to the account.
3. **Next.js** builds with OpenNext (`@opennextjs/cloudflare`) and its read-only static-assets
   cache, so no R2 or KV. Static export was rejected: it needs edits to the template's config and
   route handlers, and loses server rendering.
4. **`block.json` gains two fields**, for app blocks only (`schemaVersion` stays 1):
   - `perTemplate.<template>`: `dependencies`, `devDependencies` and `scripts` added to apps of
     that template;
   - `conflicts`: blocks that cannot share an app with it. `cloudflare` conflicts with `database`
     and `web-auth` (not validated on Workers).
5. **`deployName`** placeholder: the project name, or `<project>-<app>` in a monorepo, because
   Worker names are unique per account.
6. The base `.gitignore` ignores `.open-next`, `.wrangler` and `.dev.vars*`.

## Consequences

- Next.js runs the Worker for every page request, so the free daily and CPU limits apply to page
  views. Astro pages do not run it.
- CPU time per request cannot be measured locally; no deploy to a real account was made.
- `elyvan add cloudflare` does not update the `.gitignore` of a project generated earlier: the
  three entries are added by hand.
- Fastify is not supported.
- `compatibility_date` is a runtime pin kept in the block, not in `versions/`.
