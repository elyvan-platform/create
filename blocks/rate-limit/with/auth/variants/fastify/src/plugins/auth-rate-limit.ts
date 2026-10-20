import fp from "fastify-plugin";
import { clientKey, limit } from "../rate-limit/limit.ts";

/** Better Auth routes that take a password or send an email, by path under /api/auth. */
const guarded = new Set(["/sign-in/email", "/sign-up/email", "/request-password-reset"]);

/**
 * Per account and IP, on top of the per-IP limit: 10 attempts per 15 minutes slow down password
 * guessing on one account without locking its owner out from elsewhere.
 */
export const plugin = fp(
	async (app) => {
		const perAccount = limit(app, {
			name: "auth",
			max: 10,
			windowSeconds: 15 * 60,
			key: (request) => {
				const body: unknown = request.body;
				const email =
					typeof body === "object" && body !== null && "email" in body ? String(body.email) : "";
				return `${clientKey(request)}|${email.trim().toLowerCase()}`;
			},
		});
		// preHandler: the key needs the parsed body.
		app.addHook("preHandler", async (request, reply) => {
			const path = request.url.split("?")[0]?.replace(/^\/api\/auth/, "") ?? "";
			if (
				request.method !== "POST" ||
				!request.url.startsWith("/api/auth/") ||
				!guarded.has(path)
			) {
				return;
			}
			return perAccount(request, reply);
		});
	},
	{ name: "auth-rate-limit", dependencies: ["rate-limit", "auth"] },
);
