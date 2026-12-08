import { createHash } from "node:crypto";
import type { Env } from "../env/index.ts";

/** The one scope a token needs to use the MCP endpoint. */
export const MCP_SCOPE = "mcp";
export const MCP_PATH = "/mcp";
export const MCP_SIGN_IN_PAGE = "/mcp/oauth/sign-in";
export const MCP_CONSENT_PAGE = "/mcp/oauth/consent";
/** Access tokens start with it, so secret scanners can recognise them; it is not stored. */
export const MCP_TOKEN_PREFIX = "mcp_at_";

/** Canonical URI of the MCP server (RFC 8707 resource): tokens are bound to it. */
export const mcpResource = (env: Env) => new URL(MCP_PATH, env.AUTH_BASE_URL).href;
/** Better Auth is the issuer: the auth routes' base URL. */
export const mcpIssuer = (env: Env) => new URL("/api/auth", env.AUTH_BASE_URL).href;
/** RFC 9728 path insertion: the metadata of the resource /mcp. */
export const resourceMetadataPath = `/.well-known/oauth-protected-resource${MCP_PATH}`;
/** RFC 8414 path insertion for the issuer path /api/auth. */
export const authServerMetadataPath = "/.well-known/oauth-authorization-server/api/auth";

/** How access and refresh tokens are stored: SHA-256, so the database never holds a usable token. */
export const hashToken = (token: string) => createHash("sha256").update(token).digest("base64url");
