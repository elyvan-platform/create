import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { run } from "./cli.js";
import type { Io } from "./io.js";
import { cliVersion } from "./version.js";

function capture(cwd = process.cwd()): { io: Io; out: () => string; err: () => string } {
	let out = "";
	let err = "";
	return {
		io: {
			stdout: (text) => {
				out += text;
			},
			stderr: (text) => {
				err += text;
			},
			cwd,
			prompter: null,
		},
		out: () => out,
		err: () => err,
	};
}

describe("elyvan", () => {
	it("prints help and exits 0 with --help", async () => {
		const { io, out } = capture();
		expect(await run(["--help"], io)).toBe(0);
		expect(out()).toContain("Usage: elyvan <command>");
		expect(out()).toContain("info");
		expect(out()).toContain("list");
	});

	it("prints help and exits 1 without a command", async () => {
		const { io, out } = capture();
		expect(await run([], io)).toBe(1);
		expect(out()).toContain("Usage: elyvan <command>");
	});

	it("prints the version", async () => {
		const { io, out } = capture();
		expect(await run(["--version"], io)).toBe(0);
		expect(out()).toBe(`${cliVersion()}\n`);
	});

	it("fails with a hint on an unknown command", async () => {
		const { io, err } = capture();
		expect(await run(["nope"], io)).toBe(1);
		expect(err()).toContain("error: Unknown command: nope");
		expect(err()).toContain("hint:");
	});

	it("fails on an unknown option, as JSON on stdout with --json", async () => {
		const { io, out } = capture();
		expect(await run(["info", "--json", "--nope"], io)).toBe(1);
		expect(JSON.parse(out())).toMatchObject({
			error: { message: expect.stringContaining("--nope") },
		});
	});

	it("shows command help", async () => {
		const { io, out } = capture();
		expect(await run(["create", "--help"], io)).toBe(0);
		expect(out()).toContain("Usage: elyvan create");
	});

	it("lists create options in its help", async () => {
		const { io, out } = capture();
		expect(await run(["create", "--help"], io)).toBe(0);
		expect(out()).toContain("--app <name>:<template>");
		expect(out()).toContain("--no-install");
	});
});

describe("elyvan create", () => {
	const quiet = ["--no-git", "--no-install"];

	it("creates a single-app project without installing", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "elyvan-create-"));
		const { io, out } = capture(cwd);
		expect(await run(["create", "acme", "--template", "fastify", ...quiet], io)).toBe(0);
		expect(out()).toContain("Created acme (single app: acme (fastify))");
		expect(out()).toContain("pnpm install");
		const manifest: unknown = JSON.parse(readFileSync(join(cwd, "acme", "elyvan.json"), "utf8"));
		expect(manifest).toMatchObject({ name: "acme", shape: "single", scope: null });
	});

	it("creates a monorepo from --app flags and reports JSON", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "elyvan-create-"));
		const { io, out } = capture(cwd);
		const args = [
			"create",
			"acme",
			"--app",
			"api:fastify",
			"--app",
			"web:nextjs",
			"--with",
			"vitest",
		];
		expect(await run([...args, ...quiet, "--json"], io)).toBe(0);
		const result: unknown = JSON.parse(out());
		expect(result).toMatchObject({
			name: "acme",
			directory: join(cwd, "acme"),
			git: false,
			installed: false,
			manifest: { shape: "monorepo", scope: "@acme" },
		});
		expect(existsSync(join(cwd, "acme", "apps", "web", "src", "app", "endpoints.test.ts"))).toBe(
			true,
		);
	});

	it("writes nothing with --dry-run", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "elyvan-create-"));
		const { io, out } = capture(cwd);
		expect(await run(["create", "acme", "--yes", "--dry-run"], io)).toBe(0);
		expect(out()).toContain("Would create acme");
		expect(out()).toContain("  src/server.ts");
		expect(existsSync(join(cwd, "acme"))).toBe(false);
	});

	it("requires a name without a terminal or --yes", async () => {
		const { io, err } = capture(mkdtempSync(join(tmpdir(), "elyvan-create-")));
		expect(await run(["create", ...quiet], io)).toBe(1);
		expect(err()).toContain("A project name is required.");
	});

	it("defaults the name with --yes", async () => {
		const { io, out } = capture(mkdtempSync(join(tmpdir(), "elyvan-create-")));
		expect(await run(["create", "--yes", "--dry-run", "--json"], io)).toBe(0);
		expect(JSON.parse(out())).toMatchObject({ name: "my-app" });
	});

	it("refuses a non-empty target directory", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "elyvan-create-"));
		writeFileSync(join(cwd, "file.txt"), "user file\n");
		const { io, err } = capture(cwd);
		expect(await run(["create", "acme", "--dir", ".", ...quiet], io)).toBe(1);
		expect(err()).toContain("is not empty");
		expect(readFileSync(join(cwd, "file.txt"), "utf8")).toBe("user file\n");
	});

	it.each([
		[["create", "Acme"], "must be kebab-case"],
		[["create", "acme", "--template", "vite"], "Unknown template: vite."],
		[["create", "acme", "--app", "api"], "Use --app <name>:<template>"],
		[["create", "acme", "--template", "fastify", "--app", "a:fastify"], "use one"],
		[["create", "acme", "--with", "config"], "does not support single projects"],
		[["create", "acme", "--shape", "triple"], "--shape"],
		[["create", "acme", "--scope", "acme", "--shape", "monorepo"], "must look like @acme"],
		[["create", "acme", "--app", "config:fastify"], "taken by the config package"],
	])("rejects %j", async (argv, message) => {
		const { io, err } = capture(mkdtempSync(join(tmpdir(), "elyvan-create-")));
		expect(await run([...argv, ...quiet], io)).toBe(1);
		expect(err()).toContain(message);
	});

	it("asks for missing answers when interactive", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "elyvan-create-"));
		const answers: unknown[] = [
			"monorepo",
			"@team",
			"fastify",
			"api",
			true,
			"nextjs",
			"site",
			false,
		];
		const asked: string[] = [];
		const next = (question: string): unknown => {
			asked.push(question);
			return answers.shift();
		};
		const { io, out } = capture(cwd);
		const interactive = {
			...io,
			prompter: {
				text: async (question: string) => String(next(question)),
				select: async <T extends string>(question: string, choices: readonly { value: T }[]) => {
					const answer = next(question);
					const choice = choices.find((candidate) => candidate.value === answer);
					if (choice === undefined) {
						throw new Error(`Unexpected answer ${String(answer)} to ${question}`);
					}
					return choice.value;
				},
				confirm: async (question: string, defaultValue: boolean) =>
					question.startsWith("Add ") && !question.startsWith("Add another")
						? defaultValue
						: Boolean(next(question)),
				close: () => {},
			},
		};
		expect(await run(["create", "acme", ...quiet, "--json", "--dry-run"], interactive)).toBe(0);
		expect(answers).toEqual([]);
		expect(JSON.parse(out())).toMatchObject({
			manifest: {
				scope: "@team",
				apps: [
					{ name: "api", template: "fastify", path: "apps/api" },
					{ name: "site", template: "nextjs", path: "apps/site" },
				],
			},
		});
		expect(asked[0]).toBe("Project shape");
	});
});

describe("elyvan info", () => {
	it("reports runtime information as JSON", async () => {
		const { io, out } = capture(mkdtempSync(join(tmpdir(), "elyvan-info-")));
		expect(await run(["info", "--json"], io)).toBe(0);
		const info: unknown = JSON.parse(out());
		expect(info).toMatchObject({
			cli: cliVersion(),
			node: process.versions.node,
			platform: process.platform,
			manifest: null,
		});
	});

	it("detects elyvan.json in the current directory", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "elyvan-info-"));
		writeFileSync(join(cwd, "elyvan.json"), "{}\n");
		const { io, out } = capture(cwd);
		expect(await run(["info", "--json"], io)).toBe(0);
		expect(JSON.parse(out())).toMatchObject({ manifest: join(cwd, "elyvan.json") });
	});

	it("prints a human summary", async () => {
		const { io, out } = capture(mkdtempSync(join(tmpdir(), "elyvan-info-")));
		expect(await run(["info"], io)).toBe(0);
		expect(out()).toContain(`elyvan   ${cliVersion()}`);
		expect(out()).toContain("no elyvan.json");
	});
});

describe("elyvan list", () => {
	it("lists templates and blocks as JSON", async () => {
		const { io, out } = capture();
		expect(await run(["list", "--json"], io)).toBe(0);
		const catalog: unknown = JSON.parse(out());
		expect(catalog).toMatchObject({
			templates: [{ id: "astro" }, { id: "expo" }, { id: "fastify" }, { id: "nextjs" }],
			blocks: expect.arrayContaining([expect.objectContaining({ id: "vitest" })]),
		});
	});

	it("filters by section", async () => {
		const { io, out } = capture();
		expect(await run(["list", "templates", "--json"], io)).toBe(0);
		expect(Object.keys(JSON.parse(out()))).toEqual(["templates"]);
	});

	it("prints a human list", async () => {
		const { io, out } = capture();
		expect(await run(["list"], io)).toBe(0);
		expect(out()).toContain("Templates\n  astro");
		expect(out()).toContain("  vitest");
	});

	it("rejects an unknown section", async () => {
		const { io, err } = capture();
		expect(await run(["list", "apps"], io)).toBe(1);
		expect(err()).toContain("Unexpected argument: apps");
	});
});
