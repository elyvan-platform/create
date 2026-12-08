import { fromNodeHeaders } from "better-auth/node";
import fp from "fastify-plugin";
import { type AuditActor, recordAudit, requestActor } from "../audit/audit.ts";

/**
 * Records MCP tool calls (who, which tool, which client, how it ended; never arguments or results)
 * and the clients users authorize. Both happen after the fact, so a failure to write is logged.
 */
export const plugin = fp(
	async (app) => {
		app.mcpCallObservers.push(async ({ tool, principal, status, durationMs, requestId }) => {
			const actor: AuditActor = { type: "user", id: principal.userId, requestId, ipHash: null };
			await recordAudit(app.db, actor, {
				action: "mcp.tool_called",
				entityType: "mcp_tool",
				entityId: tool,
				metadata: { clientId: principal.clientId, status, durationMs },
			});
		});

		app.addHook("onSend", async (request, reply, payload) => {
			const body: unknown = request.body;
			if (
				request.url.split("?")[0] !== "/api/auth/oauth2/consent" ||
				reply.statusCode !== 200 ||
				typeof body !== "object" ||
				body === null ||
				!("accept" in body) ||
				body.accept !== true ||
				!("oauth_query" in body) ||
				typeof body.oauth_query !== "string"
			) {
				return payload;
			}
			try {
				const session = await app.auth.api.getSession({
					headers: fromNodeHeaders(request.headers),
				});
				await recordAudit(app.db, requestActor(request, session?.user.id ?? null), {
					action: "mcp.client_authorized",
					entityType: "oauth_client",
					entityId: new URLSearchParams(body.oauth_query).get("client_id"),
				});
			} catch (error) {
				request.log.error({ err: error }, "audit event not written");
			}
			return payload;
		});
	},
	{ name: "audit-mcp", dependencies: ["mcp", "audit"] },
);
