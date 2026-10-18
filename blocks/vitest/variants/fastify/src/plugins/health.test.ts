import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { loadEnv } from "../env/load.ts";

describe("operational endpoints", () => {
	let app: FastifyInstance;

	beforeEach(async () => {
		app = await buildApp({ env: loadEnv() });
	});

	afterEach(async () => {
		await app.close();
	});

	it("answers /health", async () => {
		const response = await app.inject({ method: "GET", url: "/health" });
		expect(response.statusCode).toBe(200);
		expect(response.json()).toEqual({ status: "ok" });
	});

	it("answers /ready when every readiness check passes", async () => {
		app.readinessChecks.push({ name: "passing", check: async () => {} });
		const response = await app.inject({ method: "GET", url: "/ready" });
		expect(response.statusCode).toBe(200);
		expect(response.json()).toEqual({ status: "ready" });
	});

	it("answers /ready with 503 and the failing checks", async () => {
		app.readinessChecks.push({
			name: "failing",
			check: async () => {
				throw new Error("not ready");
			},
		});
		const response = await app.inject({ method: "GET", url: "/ready" });
		expect(response.statusCode).toBe(503);
		expect(response.json()).toEqual({ status: "unavailable", failing: ["failing"] });
	});

	it("answers /version with the package name and version", async () => {
		const response = await app.inject({ method: "GET", url: "/version" });
		expect(response.statusCode).toBe(200);
		expect(response.json()).toEqual({
			name: expect.any(String),
			version: expect.any(String),
		});
	});
});
