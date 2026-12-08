# MCP server

The endpoint is `<AUTH_BASE_URL>/mcp`. The API is its own OAuth server: the user signs in and
consents on pages it serves.

## Add a tool

Copy `tools/whoami.ts` to a new file in `tools/`, change its name, input and `run`, and restart.
Filter every query by `principal.userId`.

## Give someone access

Nobody can connect until you allow it. The user signs up first
(`POST /api/auth/sign-up/email`), then:

```bash
pnpm mcp:grant person@example.com    # add --allow-unverified without the email block
pnpm mcp:revoke person@example.com   # disconnects at once
```

## Connect a client

- **Claude and ChatGPT:** add a custom connector with the endpoint URL. `AUTH_BASE_URL` must be the
  public HTTPS URL of this API.
- **Claude Code:** `claude mcp add --transport http <name> <url>`, then `/mcp` to sign in.
- **Other hosted clients:** add their redirect host to `MCP_REDIRECT_HOSTS`.
