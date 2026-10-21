import { fromNodeHeaders } from "better-auth/node";
import type { FastifyRequest } from "fastify";
import fp from "fastify-plugin";
import { recordAudit, requestActor } from "../audit/audit.ts";
import { type AuthEventRule, authEventRules } from "../audit/auth-events.ts";

declare module "fastify" {
	interface FastifyRequest {
		/** The audited Better Auth route of the request and the user its session belonged to. */
		auditAuth: { readonly rule: AuthEventRule; readonly userId: string | null } | null;
	}
}

function authPath(request: FastifyRequest): string | null {
	const path = request.url.split("?")[0] ?? "";
	return request.method === "POST" && path.startsWith("/api/auth/")
		? path.slice("/api/auth".length)
		: null;
}

function json(payload: unknown): Record<string, unknown> {
	if (typeof payload !== "string") {
		return {};
	}
	try {
		const value: unknown = JSON.parse(payload);
		return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
	} catch {
		return {};
	}
}

/**
 * Records sign-ins, second factors, sign-ups, sign-outs, password resets, admin actions and tenant
 * membership changes made through Better Auth (src/audit/auth-events.ts). Better Auth commits
 * those changes itself, so the event is written after its answer: a failure to write it is logged
 * as an error, as the change cannot be undone.
 */
export const plugin = fp(
	async (app) => {
		app.decorateRequest("auditAuth", null);

		// Before Better Auth runs: the session, which sign-out and revocations end.
		app.addHook("preHandler", async (request) => {
			const path = authPath(request);
			const rule = path === null ? undefined : authEventRules[path];
			if (rule === undefined) {
				return;
			}
			const session = await app.auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
			request.auditAuth = { rule, userId: session?.user.id ?? null };
		});

		app.addHook("onSend", async (request, reply, payload) => {
			const audited = request.auditAuth;
			if (audited === null) {
				return payload;
			}
			const status = reply.statusCode;
			const succeeded = status >= 200 && status < 300;
			if (!succeeded && (audited.rule.failures === undefined || status >= 500)) {
				return payload;
			}
			const body =
				typeof request.body === "object" && request.body !== null
					? (request.body as Record<string, unknown>)
					: {};
			const event = succeeded
				? audited.rule.event(body, json(payload), audited.userId)
				: {
						action: audited.rule.failures ?? "auth.failed",
						entityType: "user",
						entityId: audited.userId,
						metadata: { status, code: json(payload).code },
					};
			// Without a session before the call, a successful sign-in or sign-up is made by its user.
			const actorId =
				audited.userId ??
				(succeeded && event.entityType === "user" ? (event.entityId ?? null) : null);
			try {
				await recordAudit(app.db, requestActor(request, actorId), event);
			} catch (error) {
				request.log.error({ err: error, action: event.action }, "audit event not written");
			}
			return payload;
		});
	},
	{ name: "audit-auth", dependencies: ["auth", "database"] },
);
