import { normalizeIP } from "@fastify/rate-limit";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

// Limits built on @fastify/rate-limit's counters (in memory, per instance: with N instances a
// client gets up to N times the limit). A refused request gets 429 `{ "error": "rate_limited" }`
// and Retry-After, like the API's other refusals.

export type LimitOptions = {
	/** Names the counters, so limits on the same key never share them. */
	readonly name: string;
	/** Requests allowed per window and key. */
	readonly max: number;
	readonly windowSeconds: number;
	/** What is counted; defaults to `clientKey(request)`. */
	readonly key?: (request: FastifyRequest) => string;
};

/** Proxies trusted for the client IP; read defensively, as projects made before it lack it. */
export function trustedHops(env: object): number | undefined {
	const hops: unknown = Reflect.get(env, "TRUST_PROXY_HOPS");
	return typeof hops === "number" ? hops : undefined;
}

/**
 * The client IP, normalised as @fastify/rate-limit does: IPv6 addresses count per /64 and in one
 * spelling, so rotating addresses inside a network gives no fresh allowance.
 *
 * When TRUST_PROXY_HOPS is set but `request.ip` is still the socket address, `src/app.ts` predates
 * it (projects made before it) and does not pass it to Fastify; the IP is then read from
 * X-Forwarded-For the same way Fastify's `trustProxy` would.
 */
export function clientKey(request: FastifyRequest): string {
	const hops = trustedHops(request.server.env) ?? 0;
	const forwarded = request.headers["x-forwarded-for"];
	let ip = request.ip;
	if (hops > 0 && typeof forwarded === "string" && ip === request.socket.remoteAddress) {
		const chain = forwarded
			.split(",")
			.map((entry) => entry.trim())
			.filter((entry) => entry !== "");
		ip = chain[Math.max(chain.length - hops, 0)] ?? ip;
	}
	return normalizeIP(ip);
}

export type Limit = (
	request: FastifyRequest,
	reply: FastifyReply,
) => Promise<FastifyReply | undefined>;

/**
 * A hook (`onRequest`, or `preHandler` when the key reads the body) that answers 429 once a key has
 * used up its window. Needs the rate-limit plugin, e.g.
 * `{ preHandler: [limit(app, { name: "export", max: 5, windowSeconds: 3600 })] }`.
 */
export function limit(app: FastifyInstance, options: LimitOptions): Limit {
	const key = options.key ?? clientKey;
	const check = app.createRateLimit({
		max: options.max,
		timeWindow: options.windowSeconds * 1000,
		keyGenerator: (request) => `${options.name}:${key(request)}`,
	});
	return async (request, reply) => {
		const result = await check(request);
		if (result.isAllowed || !result.isExceeded) {
			return undefined;
		}
		return reply
			.code(429)
			.header("retry-after", String(result.ttlInSeconds))
			.send({ error: "rate_limited" });
	};
}
