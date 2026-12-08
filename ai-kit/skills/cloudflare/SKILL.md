---
name: cloudflare
description: "Use when deploying a Next.js or Astro app to Cloudflare Workers, or changing code that must run there and stay within the free plan."
---

# Cloudflare Workers

Execution guide for the `cloudflare` block. `AGENTS.md` keeps precedence. Each app's
`CLOUDFLARE.md` has the deploy steps.

## Commands (in the app)

```bash
pnpm cloudflare:build      # build for Workers
pnpm cloudflare:preview    # run that build locally, without an account
pnpm exec wrangler login   # once
pnpm cloudflare:deploy     # build and deploy
```

`pnpm dev`, `pnpm build` and `pnpm start` keep using Node.

## Staying free

- Static asset requests are free and unlimited. Requests that run the Worker have a daily limit
  and a small CPU limit per request; over a limit they fail, they are not billed. Check the current
  numbers in Cloudflare's Workers limits page before relying on them.
- **Astro:** pages are prerendered and do not run the Worker. `export const prerender = false`
  makes a route run on it; use it only when the response depends on the request.
- **Next.js:** every page request runs the Worker, prerendered or not. Keep server rendering light
  and prefer static pages, which cost the least CPU. `next/image` optimisation is not configured.
- Add no paid or metered binding (R2, KV, Images, Queues) without the owner's agreement.

## Rules

- No database: the block cannot share an app with `database` or `web-auth`.
- The Workers runtime is not Node: check a library there with `cloudflare:preview` before using it.
- Secrets go in `pnpm exec wrangler secret put NAME` (locally in `.dev.vars`, never committed).
  Do not deploy from a machine whose `.env` files hold secrets: build output can include them.
- Astro sessions are off; configure a session driver before using `Astro.session`.
- The Node config (`astro.config.ts`, `next.config.ts`) is shared by both builds.
