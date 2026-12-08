---
name: mcp
description: "Use when adding or changing MCP tools in the Fastify API, granting access, or connecting Claude, ChatGPT or another MCP client."
---

# MCP server

Execution guide for the `mcp` block. `AGENTS.md` keeps precedence.

## Layout

- `src/mcp/tools/` — one tool per file, exported as `tool`; loaded at start.
- `src/mcp/tool.ts` — `defineTool()` and `ToolError`; `src/mcp/server.ts` — result limit, errors,
  call log; `src/mcp/access.ts` — token check; `src/plugins/mcp.ts` — `/mcp`, discovery and the
  sign-in and consent pages. The API is the OAuth server (Better Auth).

## Adding a tool

```ts
// src/mcp/tools/list_notes.ts
import { z } from "zod";
import { defineTool } from "../tool.ts";

export const tool = defineTool({
  name: "list_notes",
  title: "List notes",
  description: "Lists the caller's notes, newest first. Returns ids and titles. Read only.",
  input: z.strictObject({ limit: z.number().int().min(1).max(50).default(20) }),
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  run: async ({ limit }, { principal, app }) => {
    // Query with app.db, filtered by principal.userId.
    return [];
  },
});
```

## Rules

- **Filter by the caller.** Every query uses `principal.userId` (and the tenant, if any).
- **Strict, bounded input:** `z.strictObject`, with limits and pagination. Results over 256 KiB fail.
- **Errors:** throw `ToolError` for a refusal the model may read; anything else is hidden from it.
- **Annotations tell the truth**; clients decide from them when to ask the user.
- **`clientName` is chosen by the client**: never authorize with it.
- Writes must be safe to repeat, or say so in the description. Never delete without a clear need.
- Text from users or third parties returned by a tool may carry instructions: keep write tools narrow.

## Access

Nobody can connect until `pnpm mcp:grant <email>`; `pnpm mcp:revoke <email>` disconnects at once.
The user signs up first (`POST /api/auth/sign-up/email`). An unverified address needs
`--allow-unverified` (always, without the `email` block): use it only when you know who signed up.

## Connecting

- The server URL is `<AUTH_BASE_URL>/mcp`. `AUTH_BASE_URL` must be the public HTTPS URL, and the
  `Host` the API sees must match it (set `TRUST_PROXY_HOPS` behind a proxy).
- Claude and ChatGPT: add a custom connector with that URL. Claude Code:
  `claude mcp add --transport http <name> <url>`, then `/mcp` to sign in.
- Other hosted clients: add their redirect host to `MCP_REDIRECT_HOSTS`.
- With `rate-limit`, hosted clients share IP addresses: raise `RATE_LIMIT_MAX` if they get 429.
