import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { assetsRoot } from "./assets.js";
import { listFiles } from "./engine/render.js";
import { loadUnits, loadVersionMatrix } from "./engine/units.js";

// Repository guards (ADR 0005): the shipped assets stay valid and keep a single version source.

const root = assetsRoot();

describe("repository guards", () => {
	it("loads every manifest and the version matrix", () => {
		const units = loadUnits(root);
		expect(units.apps.size).toBeGreaterThan(0);
		expect(Object.keys(loadVersionMatrix(root).packages).length).toBeGreaterThan(0);
	});

	it("declares no dependency versions in templates or blocks", () => {
		// A semantic version not embedded in a longer dotted number (0.0.0.0 is an address).
		const version = /(?<![\d.])\d+\.\d+\.\d+(?![\d.])/;
		const offenders = ["templates", "blocks"].flatMap((dir) =>
			listFiles(join(root, dir)).flatMap((file) =>
				readFileSync(join(root, dir, file), "utf8")
					.split("\n")
					.filter((line) => version.test(line) && line.trim() !== '"version": "0.0.0",')
					.map((line) => `${dir}/${file}: ${line.trim()}`),
			),
		);
		expect(offenders).toEqual([]);
	});

	it("has agent instructions for every app template", () => {
		const missing = [...loadUnits(root).apps.keys()].filter(
			(id) => !existsSync(join(root, "ai-kit/instructions", `${id}.instructions.md.tmpl`)),
		);
		expect(missing).toEqual([]);
	});

	it("keeps the two copies of tsconfig.base.json identical", () => {
		const read = (path: string) => readFileSync(join(root, path), "utf8");
		expect(read("templates/shapes/single/files/tsconfig.base.json")).toBe(
			read("blocks/config/files/tsconfig.base.json"),
		);
	});
});
