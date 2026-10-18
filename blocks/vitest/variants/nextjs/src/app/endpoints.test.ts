import { describe, expect, it } from "vitest";
import packageJson from "../../package.json";
import { GET as health } from "./health/route.ts";
import { GET as ready } from "./ready/route.ts";
import { GET as version } from "./version/route.ts";

describe("operational endpoints", () => {
	it("answers /health", async () => {
		const response = health();
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ status: "ok" });
	});

	it("answers /ready", async () => {
		const response = ready();
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ status: "ready" });
	});

	it("answers /version with the package name and version", async () => {
		const response = version();
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			name: packageJson.name,
			version: packageJson.version,
		});
	});
});
