import rateLimit from "@fastify/rate-limit";
import fp from "fastify-plugin";
import { limit } from "../rate-limit/limit.ts";

/** Probes from the platform must never be limited. */
const unlimited = new Set(["/health", "/ready", "/version"]);

/**
 * Limits every route per client IP (RATE_LIMIT_MAX per RATE_LIMIT_WINDOW_SECONDS). A root hook,
 * so it also covers routes registered before this plugin. Routes add stricter limits with
 * `limit()` from src/rate-limit/limit.ts.
 */
export const plugin = fp(
	async (app) => {
		await app.register(rateLimit, { global: false });
		const perIp = limit(app, {
			name: "ip",
			max: app.env.RATE_LIMIT_MAX,
			windowSeconds: app.env.RATE_LIMIT_WINDOW_SECONDS,
		});
		app.addHook("onRequest", async (request, reply) => {
			if (unlimited.has(request.routeOptions.url ?? "")) {
				return;
			}
			return perIp(request, reply);
		});
	},
	{ name: "rate-limit" },
);
