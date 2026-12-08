import { type ChildProcess, spawn } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { serverTemplates, type Variant, variants } from "./variants.ts";

// E2E generation harness (ADR 0005). Usage:
//   node tests/e2e/run.ts [--subset pr|all] [--variant <id>]... [--keep]
// Requires a built CLI (`pnpm build`). Exits non-zero when any step of any variant fails.

type StepResult = {
	readonly name: string;
	readonly command: string;
	readonly status: "passed" | "failed" | "not run";
	readonly durationMs: number;
	readonly output: string;
};

type Manifest = {
	readonly apps: readonly {
		readonly name: string;
		readonly template: string;
		readonly path: string;
	}[];
	readonly ai: { readonly level: string; readonly agents: readonly string[] } | null;
};

/** Each agent's entry points exist where it reads them, and every skill is well formed. */
function checkAiKit(dir: string, agents: readonly string[]): { ok: boolean; output: string } {
	const problems: string[] = [];
	const read = (path: string): string | null =>
		existsSync(join(dir, path)) ? readFileSync(join(dir, path), "utf8") : null;
	if (read("AGENTS.md") === null) {
		problems.push("AGENTS.md missing");
	}
	const skillsDir = join(dir, ".agents/skills");
	const skills = existsSync(skillsDir) ? readdirSync(skillsDir) : [];
	if (skills.length === 0) {
		problems.push(".agents/skills is empty");
	}
	for (const skill of skills) {
		const name = /^---\nname: (.+)\n/.exec(read(`.agents/skills/${skill}/SKILL.md`) ?? "")?.[1];
		if (name !== skill) {
			problems.push(`.agents/skills/${skill}/SKILL.md: frontmatter name is ${name ?? "missing"}`);
		}
	}
	if (agents.includes("claude-code")) {
		if (!(read("CLAUDE.md") ?? "").startsWith("@AGENTS.md\n")) {
			problems.push("CLAUDE.md does not import @AGENTS.md");
		}
		const link = join(dir, ".claude/skills");
		if (!existsSync(link) || realpathSync(link) !== realpathSync(skillsDir)) {
			problems.push(".claude/skills does not resolve to .agents/skills");
		}
		if (read(".claude/commands/spec.md") === null) {
			problems.push(".claude/commands/spec.md missing");
		}
	}
	if (
		agents.includes("copilot") &&
		(read(".github/copilot-instructions.md") === null ||
			read(".github/prompts/spec.prompt.md") === null)
	) {
		problems.push("Copilot instructions or prompt files missing");
	}
	const summary = `[harness] ${skills.length} skills; agents: ${agents.join(", ")}`;
	return {
		ok: problems.length === 0,
		output: problems.length === 0 ? summary : problems.join("\n"),
	};
}

const repoRoot = new URL("../../", import.meta.url).pathname;
const cli = join(repoRoot, "packages/cli/dist/bin.js");
const stepTimeoutMs = 10 * 60_000;
const smokeTimeoutMs = 60_000;

function tail(output: string, lines = 40): string {
	return output.trimEnd().split("\n").slice(-lines).join("\n");
}

function exec(command: string, args: readonly string[], cwd: string, env: NodeJS.ProcessEnv = {}) {
	return new Promise<{ code: number | null; output: string; stdout: string }>((resolve) => {
		let output = "";
		let stdout = "";
		const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, shell: false });
		const timer = setTimeout(() => {
			output += `\n[harness] timed out after ${stepTimeoutMs / 1000}s\n`;
			child.kill("SIGKILL");
		}, stepTimeoutMs);
		child.stdout.on("data", (chunk: Buffer) => {
			output += chunk.toString();
			stdout += chunk.toString();
		});
		child.stderr.on("data", (chunk: Buffer) => {
			output += chunk.toString();
		});
		child.on("error", (error) => {
			output += `\n[harness] ${error.message}\n`;
		});
		child.on("close", (code) => {
			clearTimeout(timer);
			resolve({ code, output, stdout });
		});
	});
}

async function freePort(): Promise<number> {
	return new Promise((resolve, reject) => {
		const server = createServer();
		server.once("error", reject);
		server.listen(0, "127.0.0.1", () => {
			const address = server.address();
			server.close(() => {
				if (address === null || typeof address === "string") {
					reject(new Error("No port assigned."));
				} else {
					resolve(address.port);
				}
			});
		});
	});
}

async function stop(child: ChildProcess): Promise<void> {
	if (child.exitCode !== null || child.pid === undefined) {
		return;
	}
	const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
	process.kill(-child.pid, "SIGTERM");
	const killer = setTimeout(() => {
		if (child.pid !== undefined && child.exitCode === null) {
			process.kill(-child.pid, "SIGKILL");
		}
	}, 10_000);
	await exited;
	clearTimeout(killer);
}

async function get(url: string): Promise<{ status: number; body: unknown } | null> {
	try {
		const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
		const text = await response.text();
		let body: unknown = text;
		try {
			body = JSON.parse(text);
		} catch {
			// Not JSON: kept as text and reported as a failed expectation below.
		}
		return { status: response.status, body };
	} catch {
		return null;
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

/** Starts the app's production build and checks /health, /ready and /version. */
type Start = (port: number) => { readonly command: string; readonly args: readonly string[] };

/** `pnpm start` in the app directory. */
const pnpmStart: Start = () => ({ command: "pnpm", args: ["start"] });

/** The Cloudflare build in the local Workers runtime; needs no account. */
const workersStart: Start = (port) => ({
	command: "pnpm",
	args: ["cloudflare:preview", "--port", String(port), "--ip", "127.0.0.1"],
});

/** The app's image, on the host network, with its `.env`. */
function dockerStart(image: string, appDir: string): Start {
	return (port) => ({
		command: "docker",
		args: [
			"run",
			"--rm",
			"--network",
			"host",
			"--env-file",
			join(appDir, ".env"),
			"-e",
			`PORT=${port}`,
			"-e",
			"HOST=127.0.0.1",
			"-e",
			"HOSTNAME=127.0.0.1",
			image,
		],
	});
}

async function smoke(
	appDir: string,
	start: Start = pnpmStart,
): Promise<{ ok: boolean; output: string }> {
	const port = await freePort();
	const base = `http://127.0.0.1:${port}`;
	let output = "";
	const { command, args } = start(port);
	const child = spawn(command, args, {
		cwd: appDir,
		env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", HOSTNAME: "127.0.0.1" },
		detached: true,
		shell: false,
	});
	child.stdout.on("data", (chunk: Buffer) => {
		output += chunk.toString();
	});
	child.stderr.on("data", (chunk: Buffer) => {
		output += chunk.toString();
	});
	const log = (line: string): void => {
		output += `[harness] ${line}\n`;
	};
	try {
		const deadline = Date.now() + smokeTimeoutMs;
		let health = await get(`${base}/health`);
		while (health?.status !== 200 && Date.now() < deadline && child.exitCode === null) {
			await new Promise((resolve) => setTimeout(resolve, 500));
			health = await get(`${base}/health`);
		}
		if (health?.status !== 200) {
			log(
				`/health did not answer 200 within ${smokeTimeoutMs / 1000}s (last: ${JSON.stringify(health)})`,
			);
			return { ok: false, output };
		}
		const ready = await get(`${base}/ready`);
		const version = await get(`${base}/version`);
		const checks = [
			["/health", isRecord(health.body) && health.body.status === "ok"],
			["/ready", ready?.status === 200 && isRecord(ready.body) && ready.body.status === "ready"],
			[
				"/version",
				version?.status === 200 &&
					isRecord(version.body) &&
					typeof version.body.name === "string" &&
					typeof version.body.version === "string",
			],
		] as const;
		for (const [path, ok] of checks) {
			log(`${path}: ${ok ? "ok" : "unexpected response"}`);
		}
		log(`responses: ${JSON.stringify({ health: health.body, ready, version })}`);
		return { ok: checks.every(([, ok]) => ok), output };
	} finally {
		await stop(child);
	}
}

/**
 * `docker-compose.prod.yml` with every app's `.env.production` copied from its `.env.example` (the
 * documented first step): validated, and with `up` started on free ports until every app is
 * healthy, its `/ready` checked from the host, then removed with its volumes and images.
 */
async function productionCompose(
	dir: string,
	apps: Manifest["apps"],
	up: boolean,
): Promise<{ ok: boolean; output: string }> {
	const file = ["compose", "-f", "docker-compose.prod.yml"];
	const ports = new Map<string, number>();
	const env: NodeJS.ProcessEnv = { POSTGRES_PASSWORD: "harness-only-password" };
	for (const app of apps.filter((entry) => existsSync(join(dir, entry.path, "Dockerfile")))) {
		writeFileSync(
			join(dir, app.path, ".env.production"),
			readFileSync(join(dir, app.path, ".env.example")),
		);
		const port = await freePort();
		ports.set(app.name, port);
		env[`${app.name.toUpperCase().replaceAll("-", "_")}_PORT`] = String(port);
	}
	const config = await exec("docker", [...file, "config", "-q"], dir, env);
	if (config.code !== 0 || !up) {
		return { ok: config.code === 0, output: config.output };
	}
	let output = config.output;
	try {
		const started = await exec("docker", [...file, "up", "-d", "--build", "--wait"], dir, env);
		output += started.output;
		if (started.code !== 0) {
			return { ok: false, output };
		}
		let ok = true;
		for (const [name, port] of ports) {
			const response = await fetch(`http://127.0.0.1:${port}/ready`).catch(() => null);
			const ready = response?.status === 200;
			ok &&= ready;
			output += `\n[harness] ${name}: /ready ${response?.status ?? "no answer"}`;
		}
		return { ok, output };
	} finally {
		await exec("docker", [...file, "down", "-v", "--rmi", "local"], dir, env);
	}
}

async function runVariant(variant: Variant, keep: boolean): Promise<StepResult[]> {
	const parent = mkdtempSync(join(tmpdir(), `elyvan-e2e-${variant.id}-`));
	const dir = join(parent, variant.id);
	const results: StepResult[] = [];
	let failed = false;

	const step = async (
		name: string,
		command: string,
		body: () => Promise<{ ok: boolean; output: string }>,
	): Promise<void> => {
		if (failed) {
			results.push({ name, command, status: "not run", durationMs: 0, output: "" });
			return;
		}
		const started = Date.now();
		const { ok, output } = await body();
		const durationMs = Date.now() - started;
		results.push({ name, command, status: ok ? "passed" : "failed", durationMs, output });
		console.error(`  ${ok ? "✓" : "✗"} ${name} (${(durationMs / 1000).toFixed(1)}s)`);
		if (ok) {
			for (const line of output.split("\n").filter((text) => text.startsWith("[harness]"))) {
				console.error(`    ${line}`);
			}
		} else {
			failed = true;
			console.error(tail(output).replace(/^/gm, "    | "));
		}
	};
	const run = (
		name: string,
		command: string,
		args: readonly string[],
		cwd = dir,
		env: NodeJS.ProcessEnv = {},
	) =>
		step(name, [command, ...args].join(" "), async () => {
			const { code, output } = await exec(command, args, cwd, env);
			return { ok: code === 0, output };
		});

	console.error(`\n▶ ${variant.id} → ${dir}`);
	// Steps `create` leaves to after the install (e.g. `pnpm db:generate`), as it reports them.
	let pending: string[] = [];
	if (variant.init === true) {
		// An existing, empty repository: `init` must work there and leave installing to us.
		mkdirSync(dir, { recursive: true });
		await run("git init", "git", ["init", "--quiet"]);
		await run("init", "node", [cli, "init", "--name", variant.id, ...variant.args, "--json"]);
	} else {
		const generate = [cli, "create", variant.id, ...variant.args, "--no-install", "--json"];
		await step("generate", ["node", ...generate].join(" "), async () => {
			const { code, output, stdout } = await exec("node", generate, parent);
			if (code === 0) {
				pending = (JSON.parse(stdout) as { pending: string[] }).pending;
			}
			return { ok: code === 0, output };
		});
	}
	for (const args of variant.add ?? []) {
		// The default path: `add` installs and regenerates stale `.env.example` files itself.
		await run(`add ${args.join(" ")}`, "node", [cli, "add", ...args]);
	}
	// Baseline after install: the pipeline must not change any tracked or unignored file.
	await run("install", "pnpm", ["install"]);
	for (const command of pending) {
		const [name = "", ...args] = command.split(" ");
		await run(command, name, args);
	}
	await run("stage", "git", ["add", "--all"]);
	const services = await startServices(variant.id, dir, parent, step);
	try {
		if (existsSync(join(dir, "docker-compose.yml"))) {
			await run("db:migrate", "pnpm", ["-r", "--if-present", "run", "db:migrate"]);
			await run("storage:setup", "pnpm", ["-r", "--if-present", "run", "storage:setup"]);
		}
		for (const script of ["check", "typecheck", "test", "build"]) {
			await run(script, "pnpm", [script]);
		}
		// As the generated CI runs them: against the services, after the build.
		await run("test:integration", "pnpm", ["-r", "--if-present", "run", "test:integration"]);
		for (const [command, ...args] of variant.commands ?? []) {
			if (command !== undefined) {
				await run([command, ...args].join(" "), command, args);
			}
		}
		for (const script of variant.scripts ?? []) {
			// A free port for Playwright's web server, whose default (3100) another process may hold.
			await run(script, "pnpm", [script], dir, { E2E_PORT: String(await freePort()) });
		}
		// Before "tree unchanged", which then proves the Cloudflare build output is ignored.
		await run("cloudflare:build", "pnpm", ["-r", "--if-present", "run", "cloudflare:build"]);
		await afterBuild();
	} finally {
		await services.stop();
	}

	async function afterBuild(): Promise<void> {
		await step(
			"tree unchanged",
			"git diff --name-status; git ls-files --others --exclude-standard",
			async () => {
				const changed = await exec("git", ["diff", "--name-status"], dir);
				const untracked = await exec("git", ["ls-files", "--others", "--exclude-standard"], dir);
				const output = `${changed.output}${untracked.output}`;
				return {
					ok: changed.code === 0 && untracked.code === 0 && output.trim() === "",
					output: output || "(clean)",
				};
			},
		);
		await run("doctor", "node", [cli, "doctor"]);
		// Without a terminal, sync fails rather than rewrite anything: this asserts nothing differs.
		await run("sync", "node", [cli, "sync"]);
		const manifest: Manifest | null = existsSync(join(dir, "elyvan.json"))
			? JSON.parse(readFileSync(join(dir, "elyvan.json"), "utf8"))
			: null;
		if (manifest?.ai !== undefined && manifest.ai !== null && manifest.ai.level !== "none") {
			const agents = manifest.ai.agents;
			await step("ai kit", "agent entry points and skills", async () => checkAiKit(dir, agents));
		}
		for (const app of manifest?.apps ?? []) {
			if (serverTemplates.has(app.template)) {
				await step(`smoke ${app.name}`, "pnpm start + GET /health /ready /version", () =>
					smoke(join(dir, app.path)),
				);
				if (existsSync(join(dir, app.path, "wrangler.jsonc"))) {
					const appDir = join(dir, app.path);
					await run(
						`workers bundle ${app.name}`,
						"pnpm",
						["exec", "wrangler", "deploy", "--dry-run"],
						appDir,
					);
					await step(
						`workers ${app.name}`,
						"pnpm cloudflare:preview + GET /health /ready /version",
						() => smoke(appDir, workersStart),
					);
				}
				if (existsSync(join(dir, app.path, "Dockerfile"))) {
					const image = `elyvan-e2e-${variant.id}-${app.name}`;
					const dockerfile = join(app.path, "Dockerfile");
					await run(`docker build ${app.name}`, "docker", [
						"build",
						"-q",
						"-f",
						dockerfile,
						"-t",
						image,
						".",
					]);
					await step(
						`container ${app.name}`,
						`docker run ${image} + GET /health /ready /version`,
						() => smoke(join(dir, app.path), dockerStart(image, join(dir, app.path))),
					);
					await exec("docker", ["image", "rm", "-f", image], dir);
				}
			} else if (results.some((result) => result.name === "build" && result.status === "passed")) {
				console.error(
					`  - ${app.name} (${app.template}): exported by build; device runtime not validated`,
				);
			}
		}
		if (existsSync(join(dir, "docker-compose.prod.yml"))) {
			const up = variant.production === true;
			await step(
				"production compose",
				`docker compose -f docker-compose.prod.yml ${up ? "up --build --wait + GET /ready" : "config"}`,
				() => productionCompose(dir, manifest?.apps ?? [], up),
			);
		}
	}

	if (!keep && !failed) {
		rmSync(parent, { recursive: true, force: true });
	} else {
		console.error(`  kept ${dir}`);
	}
	return results;
}

/**
 * `cp .env.example .env` in every app (the documented first step), and the development services of
 * `docker-compose.yml` on free host ports, through an override file kept outside the project.
 */
async function startServices(
	project: string,
	dir: string,
	parent: string,
	step: (
		name: string,
		command: string,
		body: () => Promise<{ ok: boolean; output: string }>,
	) => Promise<void>,
): Promise<{ stop: () => Promise<void> }> {
	const compose = join(dir, "docker-compose.yml");
	const remap = new Map<string, string>();
	// Host ports of every service, moved to free ones (one `ports: !override` per service).
	const ports = new Map<string, string[]>();
	if (existsSync(compose)) {
		let service = "";
		for (const line of readFileSync(compose, "utf8").split("\n")) {
			const name = /^ {2}([a-z0-9-]+):$/.exec(line)?.[1];
			if (name !== undefined) {
				service = name;
			}
			const port = /^ {6}- "(\d+):(\d+)"$/.exec(line);
			if (port?.[1] !== undefined && port[2] !== undefined) {
				const host = String(await freePort());
				remap.set(port[1], host);
				ports.set(service, [...(ports.get(service) ?? []), `      - "${host}:${port[2]}"`]);
			}
		}
	}
	const override = [
		"services:",
		...[...ports].flatMap(([service, lines]) => [
			`  ${service}:`,
			"    ports: !override",
			...lines,
		]),
	];
	const apps = [dir, join(dir, "apps")].flatMap((root) =>
		root === dir
			? [dir]
			: existsSync(root)
				? readdirSync(root).map((name) => join(root, name))
				: [],
	);
	for (const app of apps) {
		const example = join(app, ".env.example");
		if (existsSync(example)) {
			let env = readFileSync(example, "utf8");
			for (const [from, to] of remap) {
				env = env.replaceAll(`localhost:${from}`, `localhost:${to}`);
			}
			writeFileSync(join(app, ".env"), env);
		}
	}
	if (!existsSync(compose)) {
		return { stop: async () => {} };
	}
	const overrideFile = join(parent, "compose.override.yml");
	writeFileSync(overrideFile, `${override.join("\n")}\n`);
	const args = ["compose", "-p", `elyvan-e2e-${project}`, "-f", compose, "-f", overrideFile];
	await step("services up", `docker ${args.join(" ")} up -d --wait`, async () => {
		const { code, output } = await exec("docker", [...args, "up", "-d", "--wait"], dir);
		return { ok: code === 0, output };
	});
	return {
		stop: async () => {
			await exec("docker", [...args, "down", "-v"], dir);
		},
	};
}

async function main(): Promise<number> {
	const { values } = parseArgs({
		options: {
			subset: { type: "string", default: "pr" },
			variant: { type: "string", multiple: true },
			keep: { type: "boolean", default: false },
		},
	});
	if (!existsSync(cli)) {
		console.error(`No built CLI at ${cli}. Run \`pnpm build\` first.`);
		return 1;
	}
	const unknown = (values.variant ?? []).filter(
		(id) => !variants.some((variant) => variant.id === id),
	);
	if (unknown.length > 0 || (values.subset !== "pr" && values.subset !== "all")) {
		console.error(
			`Unknown variant or subset. Variants: ${variants.map((variant) => variant.id).join(", ")}`,
		);
		return 1;
	}
	const selected = variants.filter((variant) =>
		values.variant !== undefined
			? values.variant.includes(variant.id)
			: values.subset === "all" || variant.pr,
	);

	const versions = await Promise.all([
		exec("node", ["--version"], repoRoot),
		exec("pnpm", ["--version"], repoRoot),
	]);
	console.error(`node ${versions[0].output.trim()} · pnpm ${versions[1].output.trim()}`);

	const report: [Variant, StepResult[]][] = [];
	for (const variant of selected) {
		report.push([variant, await runVariant(variant, values.keep)]);
	}

	console.error("\nSummary");
	let allPassed = true;
	for (const [variant, results] of report) {
		const failedSteps = results.filter((result) => result.status !== "passed");
		allPassed &&= failedSteps.length === 0;
		const total = results.reduce((sum, result) => sum + result.durationMs, 0);
		const detail = results.map((result) => `${result.name}:${result.status}`).join(", ");
		console.error(
			`  ${failedSteps.length === 0 ? "PASS" : "FAIL"} ${variant.id} (${(total / 1000).toFixed(0)}s) — ${detail}`,
		);
	}
	return allPassed ? 0 : 1;
}

process.exitCode = await main();
