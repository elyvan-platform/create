import { fromNodeHeaders } from "better-auth/node";
import type { FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import fp from "fastify-plugin";
import { toIdentity } from "../auth/identity.ts";
import {
	recordStepUp,
	recordStepUpFailure,
	STEP_UP_MAX_FAILURES,
	stepUpAge,
} from "../auth/step-up.ts";
import { identityOf } from "./auth.ts";

declare module "fastify" {
	interface FastifyInstance {
		/**
		 * Guard for sensitive actions: 403 `step_up_required` unless the session confirmed a second
		 * factor (`POST /step-up`) at most `maxAgeSeconds` ago. Put it after the authorization guards,
		 * so a caller who is not allowed anyway never sees `step_up_required`.
		 */
		requireStepUp(maxAgeSeconds: number): preHandlerAsyncHookHandler;
	}
}

type StepUpBody = { readonly code?: unknown; readonly backupCode?: unknown };

/** Maximum step-up age for turning one's own second factor off or regenerating backup codes. */
const MFA_CHANGE_STEP_UP_SECONDS = 120;

/**
 * Security layer: a second factor is mandatory for superusers, it is never skipped (no trusted
 * devices), and sensitive actions need a recent step-up.
 */
export const plugin = fp(
	async (app) => {
		const adapter = (await app.auth.$context).internalAdapter;
		const identify = async (request: FastifyRequest) => {
			const session = await app.auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
			return session === null ? null : toIdentity(session);
		};
		const recentStepUp = async (sessionId: string, maxAgeSeconds: number) => {
			const age = await stepUpAge(adapter, sessionId);
			return age !== null && age <= maxAgeSeconds;
		};

		// Until a superuser enrols, their session reaches only the enrolment routes
		// (/api/auth/two-factor/enable and /verify-totp).
		app.authPolicies.push(async (identity) =>
			identity.platformRole === "superuser" && !identity.twoFactorEnabled
				? { status: 403, code: "mfa_enrollment_required" }
				: null,
		);
		app.authRouteGuards.push(async (path, request) => {
			if (path.startsWith("/admin/")) {
				const identity = await identify(request);
				return identity !== null && !identity.twoFactorEnabled
					? { status: 403, code: "mfa_enrollment_required" }
					: null;
			}
			if (path.startsWith("/two-factor/verify-")) {
				const body: unknown = request.body;
				const trusted = typeof body === "object" && body !== null && "trustDevice" in body;
				return trusted && body.trustDevice !== false
					? { status: 400, code: "trusted_devices_disabled" }
					: null;
			}
			if (path === "/two-factor/disable" || path === "/two-factor/generate-backup-codes") {
				const identity = await identify(request);
				return identity === null ||
					(await recentStepUp(identity.sessionId, MFA_CHANGE_STEP_UP_SECONDS))
					? null
					: { status: 403, code: "step_up_required" };
			}
			return null;
		});

		app.decorate("requireStepUp", (maxAgeSeconds: number) => {
			return async (request: FastifyRequest, reply: FastifyReply) => {
				if (!(await recentStepUp(identityOf(request).sessionId, maxAgeSeconds))) {
					return reply.code(403).send({ error: "step_up_required" });
				}
			};
		});

		app.post<{ Body: StepUpBody }>(
			"/step-up",
			{ preHandler: [app.authenticate] },
			async (request, reply) => {
				const identity = identityOf(request);
				if (!identity.twoFactorEnabled) {
					return reply.code(400).send({ error: "mfa_not_enabled" });
				}
				const { code, backupCode } = request.body ?? {};
				const [path, body] =
					typeof code === "string"
						? ["verify-totp", { code }]
						: typeof backupCode === "string"
							? ["verify-backup-code", { code: backupCode }]
							: [null, null];
				if (path === null) {
					return reply.code(400).send({ error: "invalid_request" });
				}
				const headers = fromNodeHeaders(request.headers);
				headers.set("content-type", "application/json");
				headers.delete("content-length");
				const response = await app.auth.handler(
					new Request(new URL(`/api/auth/two-factor/${path}`, app.env.AUTH_BASE_URL), {
						method: "POST",
						headers,
						body: JSON.stringify(body),
					}),
				);
				if (response.ok) {
					await recordStepUp(adapter, identity.sessionId);
					return { status: "ok" };
				}
				if (response.status >= 500) {
					throw new Error(`Second factor verification failed with ${response.status}.`);
				}
				if ((await recordStepUpFailure(adapter, identity.sessionId)) >= STEP_UP_MAX_FAILURES) {
					await app.auth.api.signOut({ headers: fromNodeHeaders(request.headers) });
					return reply.code(401).send({ error: "session_revoked" });
				}
				return reply.code(401).send({ error: "mfa_code_invalid" });
			},
		);
	},
	{ name: "security", dependencies: ["auth"] },
);
