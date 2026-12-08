# Cloudflare Workers

Run these in this app's folder.

```bash
pnpm cloudflare:build      # build for Workers
pnpm cloudflare:preview    # try it locally; no account needed
pnpm exec wrangler login   # once, with a free Cloudflare account
pnpm cloudflare:deploy     # build and publish
```

The Worker's name is in `wrangler.jsonc`. Set secrets with `pnpm exec wrangler secret put NAME`.

## Free plan

Files in `_next/static` and `public/` are free and unlimited. Every page request runs the Worker
and counts towards its daily and CPU limits. Over a limit, requests fail; nothing is billed on the free plan.

## Environment files

**The build copies the values of your `.env` files into the Worker.** Keep secrets and
development-only values out of them on the machine that deploys.

## Projects created before this block existed

Add `.open-next`, `.wrangler` and `.dev.vars*` to the root `.gitignore`.
