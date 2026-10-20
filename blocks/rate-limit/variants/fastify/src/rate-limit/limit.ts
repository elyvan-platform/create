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
	/** What is counted; defaults to the client IP (`request.ip`, see TRUST_PROXY_HOPS). */
	readonly key?: (request: FastifyRequest) => string;
};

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
	const key = options.key ?? ((request: FastifyRequest) => request.ip);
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
