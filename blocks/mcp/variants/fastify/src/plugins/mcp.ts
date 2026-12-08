import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import { fromNodeHeaders } from "better-auth/node";
import { eq } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import fp from "fastify-plugin";
import { toIdentity } from "../auth/identity.ts";
import { oauthClient } from "../db/schema/mcp.ts";
import { type AccessRefusal, authenticate, hasMcpAccess } from "../mcp/access.ts";
import {
	authServerMetadataPath,
	MCP_CONSENT_PAGE,
	MCP_PATH,
	MCP_SCOPE,
	MCP_SIGN_IN_PAGE,
	mcpIssuer,
	mcpResource,
	resourceMetadataPath,
} from "../mcp/config.ts";
import { consentPage, type OAuthPage, signInPage } from "../mcp/pages.ts";
import { type McpCallObserver, serveMcp } from "../mcp/server.ts";
import { loadTools } from "../mcp/tool.ts";
import { appVersion } from "../version.ts";

declare module "fastify" {
	interface FastifyInstance {
		/** Told about every MCP tool call (e.g. the `audit` block records them). */
		mcpCallObservers: McpCallObserver[];
	}
}

/** Fixed window per access token; in memory, so per instance. */
function tokenLimiter(max: number, windowMs: number) {
	const windows = new Map<string, { start: number; count: number }>();
	return (key: string, now = Date.now()): number | null => {
		const current = windows.get(key);
		if (current === undefined || now - current.start >= windowMs) {
			if (windows.size > 10_000) {
				for (const [old, window] of windows) {
					if (now - window.start >= windowMs) windows.delete(old);
				}
			}
			windows.set(key, { start: now, count: 1 });
			return null;
		}
		if (current.count < max) {
			current.count += 1;
			return null;
		}
		return Math.max(1, Math.ceil((current.start + windowMs - now) / 1000));
	};
}

const MAX_CONCURRENT_PER_TOKEN = 4;
const loopback = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//;

/**
 * The MCP endpoint (stateless Streamable HTTP at /mcp) and what its OAuth flow needs around Better
 * Auth: discovery documents, the sign-in and consent pages, and form-encoded token requests.
 */
export const plugin = fp(
	async (app) => {
		const { env } = app;
		const tools = await loadTools();
		const resource = mcpResource(env);
		const origin = new URL(env.AUTH_BASE_URL);
		const metadataUrl = new URL(resourceMetadataPath, origin).href;
		const allowedRedirectHosts = env.MCP_REDIRECT_HOSTS.split(",")
			.map((host) => host.trim())
			.filter(Boolean);
		const limit = tokenLimiter(env.MCP_RATE_LIMIT_PER_MINUTE, 60_000);
		const inflight = new Map<string, number>();
		app.decorate("mcpCallObservers", []);

		// Only users with MCP access may consent; anyone may decline. Registration accepts only the
		// redirect hosts of MCP_REDIRECT_HOSTS (and loopback, for local clients).
		app.authRouteGuards.push(async (rawPath, request) => {
			// Repeated or trailing slashes must not slip past the exact matches below.
			const path = rawPath.replace(/\/{2,}/g, "/").replace(/\/+$/, "");
			const body: unknown = request.body;
			if (path === "/oauth2/consent" && request.method === "POST") {
				const accept =
					typeof body === "object" && body !== null && "accept" in body && body.accept === true;
				if (!accept) return null;
				const session = await app.auth.api.getSession({
					headers: fromNodeHeaders(request.headers),
				});
				return session !== null && (await hasMcpAccess(app.db, session.user.id))
					? null
					: { status: 403, code: "mcp_access_required" };
			}
			if (path === "/oauth2/register" && request.method === "POST") {
				const uris =
					typeof body === "object" && body !== null && "redirect_uris" in body
						? body.redirect_uris
						: null;
				const allowed =
					Array.isArray(uris) &&
					uris.length > 0 &&
					uris.every((uri) => {
						if (typeof uri !== "string") return false;
						if (loopback.test(uri)) return true;
						try {
							const url = new URL(uri);
							return url.protocol === "https:" && allowedRedirectHosts.includes(url.hostname);
						} catch {
							return false;
						}
					});
				return allowed ? null : { status: 400, code: "redirect_uri_not_allowed" };
			}
			return null;
		});

		// RFC 9728: where clients learn which authorization server issues tokens for /mcp.
		app.get(resourceMetadataPath, async (_request, reply) =>
			reply.header("cache-control", "no-store").send({
				resource,
				authorization_servers: [mcpIssuer(env)],
				scopes_supported: [MCP_SCOPE],
				bearer_methods_supported: ["header"],
				resource_name: appVersion.name,
			}),
		);

		// RFC 8414 with path insertion: Better Auth serves it under /api/auth only.
		app.get(authServerMetadataPath, async (_request, reply) => {
			const response = await app.auth.handler(
				new Request(new URL("/api/auth/.well-known/oauth-authorization-server", origin)),
			);
			return reply
				.code(response.status)
				.header("cache-control", "no-store")
				.type("application/json")
				.send(await response.text());
		});

		const sendPage = (reply: FastifyReply, page: OAuthPage) =>
			reply
				.header("content-security-policy", page.csp)
				.header("cache-control", "no-store")
				.header("referrer-policy", "no-referrer")
				.header("x-frame-options", "DENY")
				.type("text/html; charset=utf-8")
				.send(page.html);

		for (const path of [MCP_SIGN_IN_PAGE, MCP_CONSENT_PAGE]) {
			app.get(path, async (request, reply) => {
				const params = new URL(request.url, origin).searchParams;
				const query = params.toString();
				const clientId = params.get("client_id");
				const redirectUri = params.get("redirect_uri");
				if (
					clientId === null ||
					redirectUri === null ||
					!(await verifyOAuthQueryParams(query, env.AUTH_SECRET))
				) {
					return reply.code(400).send({ error: "invalid_request" });
				}
				const [client] = await app.db
					.select({ name: oauthClient.name })
					.from(oauthClient)
					.where(eq(oauthClient.clientId, clientId))
					.limit(1);
				const input = {
					query,
					appName: appVersion.name,
					clientName: client?.name || clientId,
					redirectUri,
				};
				if (path === MCP_SIGN_IN_PAGE) {
					return sendPage(reply, signInPage(input));
				}
				const session = await app.auth.api.getSession({
					headers: fromNodeHeaders(request.headers),
				});
				const allowed = session !== null && (await hasMcpAccess(app.db, session.user.id));
				return sendPage(reply, consentPage(input, allowed));
			});
		}

		// OAuth token, revocation and introspection requests are form-encoded (RFC 6749); the auth
		// block's catch-all route only forwards JSON. These routes forward the raw form instead.
		await app.register(async (scope) => {
			scope.addContentTypeParser(
				"application/x-www-form-urlencoded",
				{ parseAs: "string", bodyLimit: 16 * 1024 },
				(_request, body, done) => done(null, body),
			);
			for (const endpoint of ["token", "revoke", "introspect"]) {
				scope.post(`/api/auth/oauth2/${endpoint}`, async (request, reply) => {
					const headers = fromNodeHeaders(request.headers);
					headers.delete("cookie");
					const body =
						typeof request.body === "string" ? request.body : JSON.stringify(request.body ?? {});
					const response = await app.auth.handler(
						new Request(new URL(request.url, origin), { method: "POST", headers, body }),
					);
					reply.code(response.status);
					for (const [name, value] of response.headers) {
						if (name !== "set-cookie") reply.header(name, value);
					}
					return reply.send(response.body === null ? null : await response.text());
				});
			}
		});

		const refuse = (reply: FastifyReply, refusal: AccessRefusal) => {
			const parts = [
				...(refusal.error === null ? [] : [`error="${refusal.error}"`]),
				`resource_metadata="${metadataUrl}"`,
				`scope="${MCP_SCOPE}"`,
			];
			return reply
				.code(refusal.status)
				.header("www-authenticate", `Bearer ${parts.join(", ")}`)
				.header("cache-control", "no-store")
				.send({ error: refusal.error ?? "unauthorized" });
		};

		app.route({
			method: ["GET", "POST", "DELETE"],
			url: MCP_PATH,
			handler: async (request: FastifyRequest, reply: FastifyReply) => {
				// DNS rebinding and cross-site requests: only this server's host, and no foreign Origin.
				const requestOrigin = request.headers.origin;
				if (
					request.host !== origin.host ||
					(requestOrigin !== undefined && requestOrigin !== origin.origin)
				) {
					request.log.warn(
						{ host: request.host, origin: requestOrigin },
						"mcp request from a foreign host or origin",
					);
					return reply.code(403).send({ error: "forbidden" });
				}
				const principal = await authenticate(app.db, resource, request.headers.authorization);
				if ("status" in principal) {
					return refuse(reply, principal);
				}
				// The policies of other layers (e.g. mandatory MFA of `security`) cover MCP callers too.
				if (app.authPolicies.length > 0) {
					const account = await (await app.auth.$context).internalAdapter.findUserById(
						principal.userId,
					);
					if (account === null) {
						return refuse(reply, { status: 401, error: "invalid_token" });
					}
					const identity = toIdentity({ user: account, session: { id: principal.tokenId } });
					for (const policy of app.authPolicies) {
						if ((await policy(identity, request)) !== null) {
							return refuse(reply, { status: 403, error: "access_denied" });
						}
					}
				}
				const retryAfter = limit(principal.tokenId);
				if (retryAfter !== null) {
					return reply
						.code(429)
						.header("retry-after", String(retryAfter))
						.send({ error: "rate_limited" });
				}
				const running = inflight.get(principal.tokenId) ?? 0;
				if (running >= MAX_CONCURRENT_PER_TOKEN) {
					return reply.code(429).header("retry-after", "1").send({ error: "rate_limited" });
				}
				inflight.set(principal.tokenId, running + 1);
				try {
					const response = await serveMcp(
						app,
						tools,
						app.mcpCallObservers,
						new Request(new URL(request.url, origin), {
							method: request.method,
							headers: fromNodeHeaders(request.headers),
							...(request.method === "POST" ? { body: JSON.stringify(request.body) } : {}),
						}),
						principal,
						request.id,
					);
					reply.code(response.status).header("cache-control", "no-store");
					for (const [name, value] of response.headers) reply.header(name, value);
					return reply.send(response.body === null ? null : await response.text());
				} finally {
					const left = (inflight.get(principal.tokenId) ?? 1) - 1;
					if (left <= 0) inflight.delete(principal.tokenId);
					else inflight.set(principal.tokenId, left);
				}
			},
		});
	},
	{ name: "mcp", dependencies: ["auth"] },
);
