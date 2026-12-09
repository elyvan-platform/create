import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
			"none",
		];
		const asked: string[] = [];
		const next = (question: string): unknown => {
			asked.push(question);
			return answers.shift();
		};
		const { io, out, err } = capture(cwd);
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
		const code = await run(["create", "acme", ...quiet, "--json", "--dry-run"], interactive);
		expect(err()).toBe("");
		expect(code).toBe(0);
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
			templates: [
				{ id: "astro" },
				{ id: "expo" },
				{ id: "fastify" },
				{ id: "nextjs" },
				{ id: "worker" },
			],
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

describe("elyvan ai, skills and new", () => {
	async function project(ai: string): Promise<string> {
		const cwd = mkdtempSync(join(tmpdir(), "elyvan-ai-"));
		const { io } = capture(cwd);
		expect(await run(["create", "acme", "--yes", "--no-git", "--no-install", "--ai", ai], io)).toBe(
			0,
		);
		return join(cwd, "acme");
	}

	function manifest(dir: string): { ai: { level: string; skills: string[] } | null } {
		return JSON.parse(readFileSync(join(dir, "elyvan.json"), "utf8"));
	}

	it("sets up the kit later, once", async () => {
		const root = await project("none");
		expect(manifest(root).ai).toMatchObject({ level: "none" });
		const init = capture(root);
		expect(
			await run(["ai", "init", "--level", "full", "--agent", "codex", "--json"], init.io),
		).toBe(0);
		const result: unknown = JSON.parse(init.out());
		expect(result).toMatchObject({ ai: { level: "full", agents: ["codex"], prompts: [] } });
		expect(existsSync(join(root, "AGENTS.md"))).toBe(true);
		expect(existsSync(join(root, "CLAUDE.md"))).toBe(false);
		expect(existsSync(join(root, ".agents/skills/spec-review/SKILL.md"))).toBe(true);
		const pkg: { scripts: Record<string, string> } = JSON.parse(
			readFileSync(join(root, "package.json"), "utf8"),
		);
		expect(pkg.scripts["changes:check"]).toBe("node scripts/validate-change-reports.ts");

		const again = capture(root);
		expect(await run(["ai", "init", "--yes"], again.io)).toBe(1);
		expect(again.err()).toContain("already set up");
	});

	it("refuses to overwrite existing files", async () => {
		const root = await project("none");
		writeFileSync(join(root, "AGENTS.md"), "mine\n");
		const init = capture(root);
		expect(await run(["ai", "init", "--yes"], init.io)).toBe(1);
		expect(init.err()).toContain("AGENTS.md");
		expect(readFileSync(join(root, "AGENTS.md"), "utf8")).toBe("mine\n");
		expect(manifest(root).ai).toMatchObject({ level: "none" });
	});

	it("adds, updates and removes skills", async () => {
		const dir = await project("standard");
		const add = capture(dir);
		expect(await run(["skills", "add", "spec-review"], add.io)).toBe(0);
		expect(manifest(dir).ai?.skills).toContain("spec-review");

		const list = capture(dir);
		expect(await run(["skills", "list", "--json"], list.io)).toBe(0);
		const listed: { skills: { name: string; installed: boolean }[] } = JSON.parse(list.out());
		expect(listed.skills.find((skill) => skill.name === "spec-review")?.installed).toBe(true);

		const skillFile = join(dir, ".agents/skills/spec-review/SKILL.md");
		writeFileSync(skillFile, "edited\n");
		const refused = capture(dir);
		expect(await run(["skills", "update"], refused.io)).toBe(1);
		expect(refused.err()).toContain("--yes");
		expect(readFileSync(skillFile, "utf8")).toBe("edited\n");
		const update = capture(dir);
		expect(await run(["skills", "update", "--yes"], update.io)).toBe(0);
		expect(readFileSync(skillFile, "utf8")).toContain("name: spec-review");

		const remove = capture(dir);
		expect(await run(["skills", "remove", "spec-review", "--yes"], remove.io)).toBe(0);
		expect(existsSync(skillFile)).toBe(false);
		expect(manifest(dir).ai?.skills).not.toContain("spec-review");
	});

	it("syncs the level and agents, keeping files edited by hand", async () => {
		const dir = await project("full");
		const changeReports = join(dir, "scripts/validate-change-reports.ts");
		writeFileSync(join(dir, "journal.md"), "my notes\n");

		const refused = capture(dir);
		expect(await run(["ai", "sync", "--level", "standard", "--agent", "codex"], refused.io)).toBe(
			1,
		);
		expect(refused.err()).toContain("--yes");
		expect(existsSync(changeReports)).toBe(true);

		const sync = capture(dir);
		expect(
			await run(
				["ai", "sync", "--level", "standard", "--agent", "codex", "--yes", "--json"],
				sync.io,
			),
		).toBe(0);
		const result: { removed: string[]; kept: string[] } = JSON.parse(sync.out());
		expect(result.kept).toEqual(["journal.md"]);
		expect(result.removed).toContain("CLAUDE.md");
		expect(existsSync(join(dir, "journal.md"))).toBe(true);
		expect(existsSync(changeReports)).toBe(false);
		expect(existsSync(join(dir, "CLAUDE.md"))).toBe(false);
		expect(existsSync(join(dir, ".agents/skills/spec-review"))).toBe(false);
		expect(existsSync(join(dir, ".agents/skills/fastify-api/SKILL.md"))).toBe(true);
		const pkg: { scripts: Record<string, string> } = JSON.parse(
			readFileSync(join(dir, "package.json"), "utf8"),
		);
		expect(pkg.scripts["changes:check"]).toBeUndefined();
		expect(manifest(dir).ai).toMatchObject({ level: "standard" });
	});

	it("adds stack skills the project lacks, and keeps extra skills", async () => {
		const dir = await project("standard");
		expect(await run(["skills", "add", "spec-review"], capture(dir).io)).toBe(0);
		expect(await run(["add", "database", "--no-install"], capture(dir).io)).toBe(0);
		// As in a project created before the database block had a skill.
		rmSync(join(dir, ".agents/skills/database"), { recursive: true });
		const recorded = JSON.parse(readFileSync(join(dir, "elyvan.json"), "utf8"));
		recorded.ai.skills = recorded.ai.skills.filter((name: string) => name !== "database");
		writeFileSync(join(dir, "elyvan.json"), JSON.stringify(recorded));
		const sync = capture(dir);
		expect(await run(["ai", "sync", "--json"], sync.io)).toBe(0);
		const result: { created: string[]; removed: string[] } = JSON.parse(sync.out());
		expect(result.created).toContain(".agents/skills/database/SKILL.md");
		expect(result.removed).toEqual([]);
		expect(manifest(dir).ai?.skills).toEqual(expect.arrayContaining(["database", "spec-review"]));
	});

	it("reports kit files that differ and replaces them only with --overwrite", async () => {
		const dir = await project("standard");
		writeFileSync(join(dir, "AGENTS.md"), "mine\n");
		const report = capture(dir);
		expect(await run(["ai", "sync", "--json"], report.io)).toBe(0);
		expect(JSON.parse(report.out()).differ).toEqual(["AGENTS.md"]);
		expect(readFileSync(join(dir, "AGENTS.md"), "utf8")).toBe("mine\n");
		expect(await run(["ai", "sync", "--overwrite", "--yes"], capture(dir).io)).toBe(0);
		expect(readFileSync(join(dir, "AGENTS.md"), "utf8")).not.toBe("mine\n");
	});

	it("needs the kit before adding skills", async () => {
		const dir = await project("none");
		const { io, err } = capture(dir);
		expect(await run(["skills", "add", "spec-review"], io)).toBe(1);
		expect(err()).toContain("elyvan ai init");
	});

	it("creates documents from templates", async () => {
		const dir = mkdtempSync(join(tmpdir(), "elyvan-new-"));
		const spec = capture(dir);
		expect(await run(["new", "spec", "Checkout", "flow"], spec.io)).toBe(0);
		expect(readFileSync(join(dir, "docs/specs/checkout-flow.md"), "utf8")).toContain(
			"# Spec — Checkout flow",
		);
		expect(await run(["new", "adr", "Use queues"], capture(dir).io)).toBe(0);
		expect(await run(["new", "adr", "Use caches"], capture(dir).io)).toBe(0);
		expect(existsSync(join(dir, "docs/adr/0002-use-caches.md"))).toBe(true);
		const pr = capture(dir);
		expect(await run(["new", "pr", "Add checkout"], pr.io)).toBe(0);
		expect(pr.out()).toContain("## What changed");
		const again = capture(dir);
		expect(await run(["new", "spec", "Checkout flow"], again.io)).toBe(1);
		expect(again.err()).toContain("already exists");
		const unknown = capture(dir);
		expect(await run(["new", "memo", "x"], unknown.io)).toBe(1);
		expect(unknown.err()).toContain("Types: adr");
	});
});

describe("elyvan add", () => {
	async function project(args: readonly string[]): Promise<string> {
		const cwd = mkdtempSync(join(tmpdir(), "elyvan-add-"));
		expect(
			await run(["create", "acme", ...args, "--no-git", "--no-install"], capture(cwd).io),
		).toBe(0);
		return join(cwd, "acme");
	}

	it("adds an app to a monorepo and reports files it does not edit", async () => {
		const dir = await project(["--app", "api:fastify"]);
		const { io, out } = capture(dir);
		expect(await run(["add", "app", "web", "--template", "nextjs", "--no-install"], io)).toBe(0);
		expect(out()).toContain("+ apps/web/package.json");
		expect(out()).toContain("! AGENTS.md");
		const workspace = readFileSync(join(dir, "pnpm-workspace.yaml"), "utf8");
		const entries = workspace.split("catalog:\n")[1]?.trim().split("\n") ?? [];
		expect(entries).toContain("  next: 16.5.1");
		expect(
			[...entries].sort((a, b) =>
				a.trim().replace(/^"/, "") < b.trim().replace(/^"/, "") ? -1 : 1,
			),
		).toEqual(entries);
		const manifest: { apps: { name: string }[] } = JSON.parse(
			readFileSync(join(dir, "elyvan.json"), "utf8"),
		);
		expect(manifest.apps.map((app) => app.name)).toEqual(["api", "web"]);
	});

	it("adds a capability to one app and refuses to add it twice", async () => {
		const dir = await project(["--app", "api:fastify", "--app", "web:nextjs"]);
		expect(await run(["add", "vitest", "--app", "api", "--no-install"], capture(dir).io)).toBe(0);
		expect(existsSync(join(dir, "apps/api/src/plugins/health.test.ts"))).toBe(true);
		expect(existsSync(join(dir, "apps/web/src/app/endpoints.test.ts"))).toBe(false);
		const again = capture(dir);
		expect(await run(["add", "vitest", "--app", "api", "--no-install"], again.io)).toBe(1);
		expect(again.err()).toContain("Nothing to add");
	});

	it("adds query with its package and provider to the client apps", async () => {
		const dir = await project(["--app", "web:nextjs", "--app", "mobile:expo"]);
		expect(await run(["add", "query", "--no-install"], capture(dir).io)).toBe(0);
		const read = (path: string) => readFileSync(join(dir, path), "utf8");
		expect(existsSync(join(dir, "packages/api-client/package.json"))).toBe(true);
		for (const app of ["web", "mobile"]) {
			expect(read(`apps/${app}/package.json`)).toContain('"@acme/api-client": "workspace:*"');
			expect(read(`apps/${app}/src/providers.tsx`)).toContain("<QueryProvider>");
		}
	});

	it("adds internal packages with any name and replans them", async () => {
		const dir = await project(["--app", "api:fastify"]);
		for (const name of ["billing", "email"]) {
			const added = capture(dir);
			expect(await run(["add", "package", name, "--no-install"], added.io)).toBe(0);
		}
		const read = (path: string) => readFileSync(join(dir, path), "utf8");
		expect(read("packages/billing/package.json")).toContain('"name": "@acme/billing"');
		expect(read("packages/email/package.json")).toContain('"@acme/config": "workspace:*"');
		expect(JSON.parse(read("elyvan.json")).packages).toContainEqual({
			name: "billing",
			block: "package",
			path: "packages/billing",
		});
		expect(await run(["doctor"], capture(dir).io)).toBe(0);
		for (const [name, message] of [
			["billing", "Duplicate package name: billing."],
			["api", 'The app name "api" is taken by the api package.'],
			["package", "reserved for the package block"],
			["Bad_Name", "must be kebab-case"],
		] as const) {
			const rejected = capture(dir);
			expect(await run(["add", "package", name, "--no-install"], rejected.io)).toBe(1);
			expect(rejected.err()).toContain(message);
		}
	});

	it("adds a worker app and keeps public capabilities off it", async () => {
		const dir = await project(["--app", "api:fastify"]);
		const added = ["add", "app", "jobs", "--template", "worker", "--no-install"];
		expect(await run(added, capture(dir).io)).toBe(0);
		expect(existsSync(join(dir, "apps/jobs/src/server.ts"))).toBe(true);
		const rejected = capture(dir);
		expect(await run(["add", "auth", "--app", "jobs", "--no-install"], rejected.io)).toBe(1);
		expect(rejected.err()).toContain("does not support worker");
	});

	it("rewrites the development doc and recreates it when missing", async () => {
		const dir = await project(["--template", "fastify"]);
		const doc = join(dir, "docs/development.md");
		expect(readFileSync(doc, "utf8")).not.toContain("db:migrate");
		rmSync(doc);
		// sentry does not change the doc: the missing file is recreated all the same.
		const unrelated = capture(dir);
		expect(await run(["add", "sentry", "--no-install"], unrelated.io)).toBe(0);
		expect(unrelated.out()).toContain("+ docs/development.md");
		rmSync(doc);
		const { io, out } = capture(dir);
		expect(await run(["add", "database", "--no-install"], io)).toBe(0);
		expect(out()).toContain("+ docs/development.md");
		expect(readFileSync(doc, "utf8")).toContain(
			"docker compose up -d --wait\npnpm db:migrate\npnpm dev",
		);
		expect(await run(["add", "storage", "--no-install"], capture(dir).io)).toBe(0);
		expect(readFileSync(doc, "utf8")).toContain("pnpm db:migrate\npnpm storage:setup");
	});

	it("never overwrites a file and never replaces a script changed by hand", async () => {
		const dir = await project(["--template", "fastify"]);
		writeFileSync(join(dir, "src/plugins/health.test.ts"), "mine\n");
		const conflict = capture(dir);
		expect(await run(["add", "vitest", "--no-install"], conflict.io)).toBe(1);
		expect(conflict.err()).toContain("already exists");
		expect(readFileSync(join(dir, "src/plugins/health.test.ts"), "utf8")).toBe("mine\n");

		const other = await project(["--template", "fastify"]);
		const pkgFile = join(other, "package.json");
		const pkg: { scripts: Record<string, string> } = JSON.parse(readFileSync(pkgFile, "utf8"));
		writeFileSync(pkgFile, JSON.stringify({ ...pkg, scripts: { ...pkg.scripts, test: "jest" } }));
		const changed = capture(other);
		expect(await run(["add", "vitest", "--no-install"], changed.io)).toBe(1);
		expect(changed.err()).toContain('"scripts.test" was changed by hand');
		expect(existsSync(join(other, "src/plugins/health.test.ts"))).toBe(false);
	});

	it.each([
		[["add", "app", "web", "--template", "nextjs"], "exactly one app"],
		[["add", "nope"], "Unknown capability: nope."],
		[["add", "package", "billing"], "A single-app project has no packages."],
		[["add", "vitest", "--app", "ghost"], "Unknown app: ghost."],
	])("rejects %j", async (argv, message) => {
		const dir = await project(["--template", "fastify"]);
		const { io, err } = capture(dir);
		expect(await run([...argv, "--no-install"], io)).toBe(1);
		expect(err()).toContain(message);
	});
});

describe("elyvan doctor", () => {
	it("syncs generated files: creates missing ones and rewrites others after confirmation", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "elyvan-sync-"));
		const args = ["create", "acme", "--with", "database", "--no-git", "--no-install"];
		expect(await run(args, capture(cwd).io)).toBe(0);
		const dir = join(cwd, "acme");
		const upToDate = capture(dir);
		expect(await run(["sync"], upToDate.io)).toBe(0);
		expect(upToDate.out()).toContain("Generated files are up to date");

		const compose = readFileSync(join(dir, "docker-compose.yml"), "utf8");
		rmSync(join(dir, "docs/development.md"));
		writeFileSync(join(dir, "docker-compose.yml"), "services: {}\n");
		writeFileSync(join(dir, "src/plugins/health.ts"), "mine\n");
		const asked = capture(dir);
		expect(await run(["sync"], asked.io)).toBe(1);
		expect(asked.err()).toContain("Pass --yes to confirm.");
		expect(existsSync(join(dir, "docs/development.md"))).toBe(false);

		const dry = capture(dir);
		expect(await run(["sync", "--dry-run", "--json"], dry.io)).toBe(0);
		expect(JSON.parse(dry.out())).toMatchObject({
			created: ["docs/development.md"],
			rewritten: ["docker-compose.yml"],
		});

		const manifestFile = join(dir, "elyvan.json");
		const manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
		writeFileSync(manifestFile, JSON.stringify({ ...manifest, generator: { cli: "0.0.1" } }));
		const synced = capture(dir);
		expect(await run(["sync", "--yes"], synced.io)).toBe(0);
		expect(synced.out()).toContain("~ elyvan.json (generator version)");
		expect(JSON.parse(readFileSync(manifestFile, "utf8")).generator.cli).toBe(cliVersion());
		expect(synced.out()).toContain("+ docs/development.md");
		expect(synced.out()).toContain("~ docker-compose.yml");
		expect(readFileSync(join(dir, "docker-compose.yml"), "utf8")).toBe(compose);
		expect(readFileSync(join(dir, "src/plugins/health.ts"), "utf8")).toBe("mine\n");
		expect(await run(["doctor"], capture(dir).io)).toBe(0);
	});

	it("passes on a fresh project and reports drift without changing anything", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "elyvan-doctor-"));
		const args = [
			"create",
			"acme",
			"--template",
			"fastify",
			"--with",
			"database",
			"--no-git",
			"--no-install",
		];
		expect(await run(args, capture(cwd).io)).toBe(0);
		const dir = join(cwd, "acme");

		const clean = capture(dir);
		expect(await run(["doctor", "--json"], clean.io)).toBe(0);
		const report: { ok: boolean; checks: { id: string; status: string }[] } = JSON.parse(
			clean.out(),
		);
		expect(report.ok).toBe(true);
		expect(report.checks.find((entry) => entry.id === "files")?.status).toBe("ok");

		rmSync(join(dir, "src/plugins/database.ts"));
		writeFileSync(join(dir, "docker-compose.yml"), "services: {}\n");
		const drift = capture(dir);
		expect(await run(["doctor"], drift.io)).toBe(1);
		expect(drift.out()).toContain("src/plugins/database.ts");
		expect(drift.out()).toContain("docker-compose.yml");
		expect(drift.out()).toContain("Nothing was changed.");
		expect(existsSync(join(dir, "src/plugins/database.ts"))).toBe(false);
	});

	it("warns when AI kit files are outdated, without failing", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "elyvan-doctor-"));
		const args = ["create", "acme", "--yes", "--no-git", "--no-install", "--ai", "standard"];
		expect(await run(args, capture(cwd).io)).toBe(0);
		const dir = join(cwd, "acme");
		const clean = capture(dir);
		expect(await run(["doctor", "--json"], clean.io)).toBe(0);
		const status = (out: string) =>
			JSON.parse(out).checks.find((entry: { id: string }) => entry.id === "ai-kit")?.status;
		expect(status(clean.out())).toBe("ok");
		writeFileSync(join(dir, "AGENTS.md"), "old\n");
		const stale = capture(dir);
		expect(await run(["doctor", "--json"], stale.io)).toBe(0);
		expect(status(stale.out())).toBe("warning");
		expect(stale.out()).toContain("AGENTS.md");
	});

	it("needs elyvan.json", async () => {
		const { io, err } = capture(mkdtempSync(join(tmpdir(), "elyvan-doctor-")));
		expect(await run(["doctor"], io)).toBe(1);
		expect(err()).toContain("No elyvan.json");
	});
});

describe("elyvan init", () => {
	const dir = () => mkdtempSync(join(tmpdir(), "elyvan-init-cmd-"));

	it("initialises an empty repository as a monorepo without apps", async () => {
		const target = dir();
		const { io, out } = capture(target);
		expect(await run(["init", "--shape", "monorepo", "--name", "acme"], io)).toBe(0);
		const manifest = JSON.parse(readFileSync(join(target, "elyvan.json"), "utf8"));
		expect(manifest.shape).toBe("monorepo");
		expect(manifest.apps).toEqual([]);
		expect(existsSync(join(target, "AGENTS.md"))).toBe(true);
		expect(existsSync(join(target, "docs", "plans", "README.md"))).toBe(true);
		expect(out()).toContain("elyvan add app");
		expect(existsSync(join(target, "node_modules"))).toBe(false);
	});

	it("initialises a single-app repository from --template", async () => {
		const target = dir();
		const { io } = capture(target);
		expect(
			await run(["init", "--shape", "single", "--template", "fastify", "--name", "acme"], io),
		).toBe(0);
		expect(existsSync(join(target, "src", "server.ts"))).toBe(true);
	});

	it("asks for the shape and the template without a terminal", async () => {
		const { io, err } = capture(dir());
		expect(await run(["init"], io)).toBe(1);
		expect(err()).toContain("shape");
		const second = capture(dir());
		expect(await run(["init", "--shape", "single", "--name", "acme"], second.io)).toBe(1);
		expect(second.err()).toContain("template");
	});

	it("assumes a monorepo with --yes", async () => {
		const target = dir();
		const { io } = capture(target);
		expect(await run(["init", "--yes", "--name", "acme"], io)).toBe(0);
		expect(JSON.parse(readFileSync(join(target, "elyvan.json"), "utf8")).shape).toBe("monorepo");
	});

	it("writes nothing with --dry-run", async () => {
		const target = dir();
		const { io, out } = capture(target);
		expect(await run(["init", "--yes", "--name", "acme", "--dry-run"], io)).toBe(0);
		expect(out()).toContain("elyvan.json");
		expect(existsSync(join(target, "elyvan.json"))).toBe(false);
	});

	it("lists conflicts and writes nothing", async () => {
		const target = dir();
		writeFileSync(join(target, "package.json"), "{}");
		const { io, err } = capture(target);
		expect(await run(["init", "--yes", "--name", "acme"], io)).toBe(1);
		expect(err()).toContain("package.json");
		expect(existsSync(join(target, "elyvan.json"))).toBe(false);
	});

	it("refuses a repository that is already a project", async () => {
		const target = dir();
		await run(["init", "--yes", "--name", "acme"], capture(target).io);
		const { io, err } = capture(target);
		expect(await run(["init", "--yes", "--name", "acme"], io)).toBe(1);
		expect(err()).toContain("already an elyvan project");
	});

	it("rejects --template for a monorepo", async () => {
		const { io, err } = capture(dir());
		expect(
			await run(["init", "--shape", "monorepo", "--template", "fastify", "--name", "acme"], io),
		).toBe(1);
		expect(err()).toContain("--template");
	});
});
