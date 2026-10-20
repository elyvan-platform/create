import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.ts";
import type { Env } from "../env/index.ts";
import { loadEnv } from "../env/load.ts";
import { limit } from "./limit.ts";

// The limits with small numbers, so a few requests reach them.

async function appWith(env: Partial<Env>, routes?: (app: FastifyInstance) => void) {
	const app = await buildApp({ env: { ...loadEnv(), RATE_LIMIT_MAX: 3, ...env } });
	routes?.(app);
	await app.ready();
	return app;
}

async function statuses(
	app: FastifyInstance,
	count: number,
	headers = {},
	remoteAddress = "198.51.100.1",
) {
	const codes: number[] = [];
	for (let index = 0; index < count; index += 1) {
		const response = await app.inject({ method: "GET", url: "/nowhere", headers, remoteAddress });
		codes.push(response.statusCode);
	}
	return codes;
}

describe("rate limit", () => {
	it("answers 429 with Retry-After once an IP has used its window", async () => {
		const app = await appWith({});
		try {
			assert.deepEqual(await statuses(app, 3), [404, 404, 404]);
			const refused = await app.inject({
				method: "GET",
				url: "/nowhere",
				remoteAddress: "198.51.100.1",
			});
			assert.equal(refused.statusCode, 429);
			assert.deepEqual(refused.json(), { error: "rate_limited" });
			assert.ok(Number(refused.headers["retry-after"]) > 0);
			assert.deepEqual(await statuses(app, 1, {}, "198.51.100.2"), [404]);
		} finally {
			await app.close();
		}
	});

	it("never limits the operational endpoints", async () => {
		const app = await appWith({ RATE_LIMIT_MAX: 1 });
		try {
			for (let index = 0; index < 5; index += 1) {
				const response = await app.inject({ method: "GET", url: "/health" });
				assert.equal(response.statusCode, 200);
			}
		} finally {
			await app.close();
		}
	});

	it("reads the client IP from X-Forwarded-For only behind trusted proxies", async () => {
		const forwarded = (ip: string) => ({ "x-forwarded-for": ip });
		const untrusted = await appWith({ TRUST_PROXY_HOPS: 0 });
		try {
			await statuses(untrusted, 3, forwarded("203.0.113.1"));
			// Changing the header does not give a new allowance: it is ignored.
			assert.deepEqual(await statuses(untrusted, 1, forwarded("203.0.113.2")), [429]);
		} finally {
			await untrusted.close();
		}
		const trusted = await appWith({ TRUST_PROXY_HOPS: 1 });
		try {
			await statuses(trusted, 3, forwarded("203.0.113.1"));
			assert.deepEqual(await statuses(trusted, 1, forwarded("203.0.113.1")), [429]);
			assert.deepEqual(await statuses(trusted, 1, forwarded("203.0.113.2")), [404]);
		} finally {
			await trusted.close();
		}
	});

	it("counts IPv6 clients per /64 network", async () => {
		const app = await appWith({ TRUST_PROXY_HOPS: 1 });
		try {
			const from = (ip: string) => ({ "x-forwarded-for": ip });
			await statuses(app, 3, from("2001:db8:1:2::a"));
			assert.deepEqual(await statuses(app, 1, from("2001:db8:1:2:ffff::b")), [429]);
			assert.deepEqual(await statuses(app, 1, from("2001:db8:1:3::a")), [404]);
		} finally {
			await app.close();
		}
	});

	it("reads X-Forwarded-For itself when src/app.ts does not trust proxies", async () => {
		const app = await buildApp({
			env: { ...loadEnv(), RATE_LIMIT_MAX: 3, TRUST_PROXY_HOPS: 1 },
			server: { trustProxy: false },
		});
		await app.ready();
		try {
			const from = (ip: string) => ({ "x-forwarded-for": ip });
			await statuses(app, 3, from("203.0.113.5"));
			assert.deepEqual(await statuses(app, 1, from("203.0.113.5")), [429]);
			assert.deepEqual(await statuses(app, 1, from("203.0.113.6")), [404]);
		} finally {
			await app.close();
		}
	});

	it("keeps the counters of a route's own limit apart from the per-IP limit", async () => {
		const app = await appWith({ RATE_LIMIT_MAX: 100 }, (routes) => {
			routes.get(
				"/test/export",
				{ onRequest: [limit(routes, { name: "export", max: 1, windowSeconds: 60 })] },
				async () => ({ ok: true }),
			);
		});
		try {
			const first = await app.inject({ method: "GET", url: "/test/export" });
			const second = await app.inject({ method: "GET", url: "/test/export" });
			assert.equal(first.statusCode, 200);
			assert.equal(second.statusCode, 429);
			assert.deepEqual(await statuses(app, 1), [404]);
		} finally {
			await app.close();
		}
	});
});
