import { and, eq, gt, isNull, or } from "drizzle-orm";
import type { Database } from "../db/client.ts";
import { user } from "../db/schema/auth.ts";
import { mcpAccess, oauthAccessToken, oauthClient } from "../db/schema/mcp.ts";
import { hashToken, MCP_SCOPE, MCP_TOKEN_PREFIX } from "./config.ts";
import type { McpPrincipal } from "./tool.ts";

/** Why a request is refused, as the MCP authorization spec answers it. */
export type AccessRefusal =
	| { readonly status: 401; readonly error: "invalid_token" | null }
	| { readonly status: 403; readonly error: "insufficient_scope" | "access_denied" };

const tokenPattern = new RegExp(`^Bearer (${MCP_TOKEN_PREFIX}[A-Za-z0-9_-]{43})$`, "i");

/**
 * Checks the access token of an MCP request against the database on every request, so revoking a
 * token, disabling its client, banning the user or withdrawing their MCP access takes effect at once.
 * A database failure throws (a 500), never a refusal.
 */
export async function authenticate(
	db: Database,
	resource: string,
	authorization: string | undefined,
	now = new Date(),
): Promise<McpPrincipal | AccessRefusal> {
	if (authorization === undefined || authorization === "") {
		return { status: 401, error: null };
	}
	const token = tokenPattern.exec(authorization.trim())?.[1];
	if (token === undefined) {
		return { status: 401, error: "invalid_token" };
	}
	const [grant] = await db
		.select({
			tokenId: oauthAccessToken.id,
			userId: oauthAccessToken.userId,
			clientId: oauthClient.clientId,
			clientName: oauthClient.name,
			scopes: oauthAccessToken.scopes,
			resources: oauthAccessToken.resources,
			banned: user.banned,
			banExpires: user.banExpires,
			allowed: mcpAccess.userId,
		})
		.from(oauthAccessToken)
		.innerJoin(oauthClient, eq(oauthClient.clientId, oauthAccessToken.clientId))
		.innerJoin(user, eq(user.id, oauthAccessToken.userId))
		.leftJoin(mcpAccess, eq(mcpAccess.userId, oauthAccessToken.userId))
		.where(
			and(
				eq(oauthAccessToken.token, hashToken(token.slice(MCP_TOKEN_PREFIX.length))),
				gt(oauthAccessToken.expiresAt, now),
				isNull(oauthAccessToken.revoked),
				isNull(oauthAccessToken.confirmation),
				or(isNull(oauthClient.disabled), eq(oauthClient.disabled, false)),
			),
		)
		.limit(1);
	// Bound to this resource only (RFC 8707): a token for another audience is not ours.
	if (grant === undefined || grant.userId === null || !grant.resources?.includes(resource)) {
		return { status: 401, error: "invalid_token" };
	}
	const banned = grant.banned === true && (grant.banExpires === null || grant.banExpires > now);
	if (banned) {
		return { status: 401, error: "invalid_token" };
	}
	if (!grant.scopes.includes(MCP_SCOPE)) {
		return { status: 403, error: "insufficient_scope" };
	}
	if (grant.allowed === null) {
		return { status: 403, error: "access_denied" };
	}
	return {
		tokenId: grant.tokenId,
		userId: grant.userId,
		clientId: grant.clientId,
		clientName: grant.clientName,
		scopes: grant.scopes,
	};
}

/** Whether a user may connect MCP clients (`pnpm mcp:grant`). */
export async function hasMcpAccess(db: Database, userId: string): Promise<boolean> {
	const [row] = await db
		.select({ userId: mcpAccess.userId })
		.from(mcpAccess)
		.where(eq(mcpAccess.userId, userId))
		.limit(1);
	return row !== undefined;
}
