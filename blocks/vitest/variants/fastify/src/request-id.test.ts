import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.ts";
import { loadEnv } from "./env/load.ts";

describe("request ids", () => {
	let app: FastifyInstance;

	beforeEach(async () => {
		app = await buildApp({ env: loadEnv() });
	});

	afterEach(async () => {
		await app.close();
	});

	it("keeps the caller's request id and returns it", async () => {
		const response = await app.inject({
			method: "GET",
			url: "/health",
			headers: { "x-request-id": "req_abc123" },
		});
		expect(response.headers["x-request-id"]).toBe("req_abc123");
	});

	it("replaces a missing or unsafe request id with a new one", async () => {
		const missing = await app.inject({ method: "GET", url: "/health" });
		const unsafe = await app.inject({
			method: "GET",
			url: "/health",
			headers: { "x-request-id": "<script>alert(1)</script>" },
		});
		expect(missing.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
		expect(unsafe.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
	});
});
