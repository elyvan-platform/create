# ADR 0029 — MCP servers with Better Auth as the authorization server

- **Status:** Proposed
- **Date:** 2026-12-08

## Context

Several products expose MCP servers to Claude and ChatGPT, each with its own wiring. The block
should make that repeatable. The owner chose the app's own OAuth server (Better Auth) over an
external provider.

## Decision

1. **An app block, `mcp`, for Fastify**, requiring `auth` and `database`.
2. **MCP SDK v2** (`@modelcontextprotocol/server`), stateless Streamable HTTP at `/mcp`, a new
   server per request. One tool per file in `src/mcp/tools/`.
3. **Better Auth is the authorization server** (`@better-auth/oauth-provider`, same version as
   `better-auth`): PKCE, dynamic client registration, rotating refresh tokens, and opaque access
   tokens bound to `/mcp`, stored hashed and checked in the database on every request.
4. **Access is closed by default.** A user connects only after `pnpm mcp:grant <email>`; signing up
   grants nothing. Unverified addresses are refused unless explicitly allowed.
5. **Redirects are restricted** to `MCP_REDIRECT_HOSTS` (Claude and ChatGPT) and loopback.
6. The API serves the sign-in and consent pages, with a strict content security policy.
7. The auth policies of other layers apply to MCP callers; `audit` records tool calls and
   authorized clients, never arguments or results.

## Consequences

- Rejected: SDK v1 (maintenance only), an external identity provider, JWT access tokens (no
  immediate revocation).
- Rate and concurrency limits are per instance. Open client registration can be spammed, limited
  by Better Auth's and the `rate-limit` block's limits.
- `src/db/schema/mcp.ts` follows the provider's tables: regenerate it when `better-auth` moves.
- Not done: client ID metadata documents (CIMD), and a run with real Claude or ChatGPT clients,
  which needs a public HTTPS URL.
