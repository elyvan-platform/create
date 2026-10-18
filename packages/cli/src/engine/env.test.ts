import { describe, expect, it } from "vitest";
import { envExampleHeader, envExportName, renderEnvExample, renderEnvIndex } from "./env.js";

describe("envExportName", () => {
	it("camel-cases the unit id", () => {
		expect(envExportName("fastify")).toBe("fastifyEnv");
		expect(envExportName("api-client")).toBe("apiClientEnv");
	});
});

describe("renderEnvExample", () => {
	it("writes defaults, required examples and commented optional variables", () => {
		const example = renderEnvExample([
			{
				id: "unit",
				vars: [
					{ name: "PORT", kind: "port", description: "Port.", default: "03000" },
					{
						name: "API_URL",
						kind: "url",
						description: "API.",
						required: true,
						example: "https://x.test",
					},
					{ name: "TOKEN", kind: "string", description: "Token." },
				],
			},
		]);
		expect(example).toBe(
			`${envExampleHeader}\n\n# Port.\nPORT=3000\n\n# API.\nAPI_URL=https://x.test\n\n# Token.\n# TOKEN=\n`,
		);
	});

	it("writes only the header without variables", () => {
		expect(renderEnvExample([])).toBe(`${envExampleHeader}\n`);
	});
});

describe("renderEnvIndex", () => {
	it("sorts imports and keeps composition order", () => {
		const index = renderEnvIndex([
			{ id: "zeta", vars: [] },
			{ id: "alpha", vars: [] },
		]);
		expect(index.indexOf('from "./alpha.ts"')).toBeLessThan(index.indexOf('from "./zeta.ts"'));
		expect(index.indexOf("...zetaEnv")).toBeLessThan(index.indexOf("...alphaEnv"));
	});
});
