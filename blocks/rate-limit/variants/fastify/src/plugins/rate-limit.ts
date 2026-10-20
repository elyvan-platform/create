import rateLimit from "@fastify/rate-limit";
import fp from "fastify-plugin";
import { limit, trustedHops } from "../rate-limit/limit.ts";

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
		if (trustedHops(app.env) === undefined) {
			// Projects made before TRUST_PROXY_HOPS: behind a proxy, every client would share one limit.
			app.log.warn(
				"TRUST_PROXY_HOPS is not in the environment schema: rate limits count the socket address. " +
					"Behind a proxy every client shares one limit; add TRUST_PROXY_HOPS (see the fastify-api skill).",
			);
		}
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
