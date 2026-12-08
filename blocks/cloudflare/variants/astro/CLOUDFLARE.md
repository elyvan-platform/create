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

Prerendered pages and files are free and unlimited. `/health`, `/ready`, `/version`, unknown
URLs and routes with `prerender = false` run the Worker and count towards its daily limit. Over a limit, requests fail; nothing is billed on the free plan.

## Environment files

Variables read through `import.meta.env` are fixed at build time. Keep secrets out of `.env` on
the machine that deploys.

## Projects created before this block existed

Add `.open-next`, `.wrangler` and `.dev.vars*` to the root `.gitignore`.
