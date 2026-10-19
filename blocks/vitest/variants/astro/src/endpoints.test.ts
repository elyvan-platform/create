import { describe, expect, it } from "vitest";
import packageJson from "../package.json";
import { GET as health } from "./pages/health.ts";
import { GET as ready } from "./pages/ready.ts";
import { GET as version } from "./pages/version.ts";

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
