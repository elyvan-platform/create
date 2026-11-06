import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { assetsRoot } from "../assets.js";
import { writeFiles } from "./apply.js";
import { planInit } from "./init.js";
import { loadKit } from "./kit.js";
import type { PlanContext, ProjectSpec } from "./plan.js";
import { agents } from "./schema.js";
import { loadUnits, loadVersionMatrix } from "./units.js";

const units = loadUnits(assetsRoot());
const context: PlanContext = {
	units,
	versions: loadVersionMatrix(assetsRoot()),
	kit: loadKit(assetsRoot(), units),
	cliVersion: "0.0.0-test",
};
const ai = { level: "standard", agents: [...agents], extraSkills: [] } as const;
const monorepo: ProjectSpec = {
	name: "acme",
	shape: "monorepo",
	scope: "@acme",
	apps: [],
	blocks: [],
	ai,
};
const single: ProjectSpec = {
	name: "acme",
	shape: "single",
	scope: null,
	apps: [{ name: "acme", template: "fastify" }],
	blocks: [],
	ai,
};

function directory(): string {
	return mkdtempSync(join(tmpdir(), "elyvan-init-"));
}

describe("planInit", () => {
	it("plans a zero-app monorepo with the base and the AI-agent support", () => {
		const result = planInit(directory(), monorepo, context);
		const paths = result.create.map((file) => file.path);
		expect(result.plan.manifest.apps).toEqual([]);
		expect(result.conflicts).toEqual([]);
		expect(paths).toEqual(
			expect.arrayContaining([
				"elyvan.json",
				"package.json",
				"pnpm-workspace.yaml",
				"turbo.json",
				"biome.json",
				".nvmrc",
				"AGENTS.md",
				"lessons.md",
				"docs/plans/README.md",
				"docs/adr/README.md",
				".agents/skills/elyvan-cli/SKILL.md",
			]),
		);
		expect(paths.some((path) => path.startsWith("apps/"))).toBe(false);
	});

	it("plans the app of a single repository at its root", () => {
		const result = planInit(directory(), single, context);
		const paths = result.create.map((file) => file.path);
		expect(result.plan.manifest.apps).toHaveLength(1);
		expect(paths).toEqual(expect.arrayContaining(["elyvan.json", "src/server.ts", "AGENTS.md"]));
	});

	it("refuses a single repository without an app", () => {
		expect(() => planInit(directory(), { ...single, apps: [] }, context)).toThrow(/needs an app/);
	});

	it("ignores .git, README-less directories and unrelated files", () => {
		const dir = directory();
		mkdirSync(join(dir, ".git"));
		writeFileSync(join(dir, "LICENSE"), "MIT");
		expect(planInit(dir, monorepo, context).conflicts).toEqual([]);
	});

	it("lists every existing planned path and creates nothing", () => {
		const dir = directory();
		writeFileSync(join(dir, "README.md"), "# mine\n");
		writeFileSync(join(dir, "package.json"), "{}");
		const result = planInit(dir, monorepo, context);
		expect(result.conflicts).toEqual(expect.arrayContaining(["README.md", "package.json"]));
		expect(result.create).toEqual([]);
	});

	it("reports a file that blocks a directory the plan needs, before writing anything", () => {
		const dir = directory();
		writeFileSync(join(dir, "docs"), "not a directory");
		const result = planInit(dir, monorepo, context);
		expect(result.conflicts).toEqual(["docs"]);
		expect(result.create).toEqual([]);
	});

	it("reports an existing project, and a second run after writing has nothing to create", () => {
		const dir = directory();
		const first = planInit(dir, monorepo, context);
		expect(first.initialised).toBe(false);
		writeFiles(dir, first.create);
		const again = planInit(dir, monorepo, context);
		expect(again.initialised).toBe(true);
		expect(again.create).toEqual([]);
		expect(again.conflicts).toContain("elyvan.json");
	});
});
