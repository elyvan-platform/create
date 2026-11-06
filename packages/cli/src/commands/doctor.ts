import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { type Command, writeJson } from "../command.js";
import { engineOwned, specFromManifest } from "../engine/add.js";
import { planAiSync } from "../engine/ai-sync.js";
import { planProject } from "../engine/plan.js";
import { readProjectManifest } from "../engine/project.js";
import { CliError } from "../errors.js";
import { cliVersion } from "../version.js";
import { loadCatalogue, projectDir } from "./shared.js";

// Reports drift between elyvan.json and the project tree (ADR 0003). Never repairs anything.

type Status = "ok" | "warning" | "error";

type Check = {
	readonly id: string;
	readonly status: Status;
	readonly message: string;
	readonly details: readonly string[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toolVersion(command: string): string | null {
	const result = spawnSync(command, ["--version"], { encoding: "utf8", shell: false });
	return result.error === undefined && result.status === 0
		? result.stdout.trim().replace(/^v/, "")
		: null;
}

/** Entries of `scripts`, `dependencies` and `devDependencies` the plan expects and the file lacks. */
function missingEntries(expected: string, actual: string): string[] {
	const want: unknown = JSON.parse(expected);
	const have: unknown = JSON.parse(actual);
	const missing: string[] = [];
	for (const key of ["scripts", "dependencies", "devDependencies"]) {
		const wanted = isRecord(want) && isRecord(want[key]) ? want[key] : {};
		const present = isRecord(have) && isRecord(have[key]) ? have[key] : {};
		for (const name of Object.keys(wanted)) {
			if (!(name in present)) {
				missing.push(`${key}.${name}`);
			}
		}
	}
	return missing;
}

export const doctorCommand: Command = {
	name: "doctor",
	summary: "Report drift between elyvan.json, the project files and the toolchain",
	usage: "elyvan doctor [--dir <path>] [--json]",
	options: { dir: { type: "string" } },
	run: async ({ io, json, args, values }) => {
		if (args.length > 0) {
			throw new CliError(`Unexpected argument: ${args[0]}`, {
				hint: "Usage: elyvan doctor [--dir <path>] [--json]",
			});
		}
		const dir = projectDir(io, values);
		const manifest = readProjectManifest(dir);
		const catalogue = loadCatalogue();
		const checks: Check[] = [];
		const check = (
			id: string,
			status: Status,
			message: string,
			details: readonly string[] = [],
		) => {
			checks.push({ id, status, message, details });
		};

		check(
			"manifest",
			"ok",
			`elyvan.json is valid (${manifest.shape}, ${manifest.apps.length} app(s)).`,
		);

		const node = process.versions.node;
		const wantedNode = catalogue.versions.runtime.node;
		check(
			"node",
			node.split(".")[0] === wantedNode ? "ok" : "warning",
			node.split(".")[0] === wantedNode
				? `Node.js ${node}.`
				: `Node.js ${node}; the project expects Node.js ${wantedNode} (.nvmrc).`,
		);
		const pnpm = toolVersion("pnpm");
		const wantedPnpm = catalogue.versions.runtime.pnpm;
		check(
			"pnpm",
			pnpm === wantedPnpm ? "ok" : "warning",
			pnpm === null
				? `pnpm not found; the project expects pnpm ${wantedPnpm}.`
				: pnpm === wantedPnpm
					? `pnpm ${pnpm}.`
					: `pnpm ${pnpm}; the project pins pnpm ${wantedPnpm} (packageManager).`,
		);

		const plan = planProject(specFromManifest(manifest), {
			...catalogue,
			cliVersion: cliVersion(),
		});
		const missing: string[] = [];
		const stale: string[] = [];
		const edited: string[] = [];
		const entries: string[] = [];
		for (const file of plan.files) {
			const path = join(dir, file.path);
			if ("target" in file) {
				if (!existsSync(path)) {
					missing.push(file.path);
				}
				continue;
			}
			if (!existsSync(path)) {
				(engineOwned(file.path) ? stale : missing).push(file.path);
				continue;
			}
			const actual = readFileSync(path, "utf8");
			if (posix.basename(file.path) === "package.json") {
				entries.push(
					...missingEntries(file.content, actual).map((entry) => `${file.path}: ${entry}`),
				);
			} else if (file.path !== "elyvan.json" && actual !== file.content) {
				(engineOwned(file.path) ? stale : edited).push(file.path);
			}
		}
		check(
			"files",
			missing.length === 0 ? "ok" : "error",
			missing.length === 0
				? "Every file elyvan.json implies exists."
				: `${missing.length} file(s) that elyvan.json implies are missing.`,
			missing,
		);
		check(
			"package-json",
			entries.length === 0 ? "ok" : "error",
			entries.length === 0
				? "package.json files have every script and dependency the apps and blocks need."
				: "Scripts or dependencies the apps and blocks need are missing.",
			entries,
		);
		check(
			"generated",
			stale.length === 0 ? "ok" : "error",
			stale.length === 0
				? "Generated files match elyvan.json."
				: "Generated files are missing or differ from what elyvan.json produces (run `elyvan sync`).",
			stale,
		);
		check(
			"edited",
			"ok",
			`${edited.length} file(s) differ from the original templates (expected as the project evolves).`,
			edited,
		);

		if (manifest.ai !== null && manifest.ai.level !== "none") {
			const kit = planAiSync(dir, manifest, catalogue, {});
			const outdated = [...kit.create.map((file) => file.path), ...kit.differ.map((f) => f.path)];
			check(
				"ai-kit",
				outdated.length === 0 ? "ok" : "warning",
				outdated.length === 0
					? "AI kit files match this elyvan."
					: `${outdated.length} AI kit file(s) are missing or differ from this elyvan (a newer catalogue or local edits). Run \`elyvan ai sync --dry-run\`, then \`elyvan ai sync --overwrite\` to update them.`,
				outdated,
			);
		}

		const errors = checks.filter((entry) => entry.status === "error").length;
		const warnings = checks.filter((entry) => entry.status === "warning").length;
		if (json) {
			writeJson(io, { directory: dir, ok: errors === 0, checks });
		} else {
			const marks: Readonly<Record<Status, string>> = { ok: "✓", warning: "!", error: "✗" };
			const lines = checks.flatMap((entry) => [
				`${marks[entry.status]} ${entry.message}`,
				...(entry.status === "ok" ? [] : entry.details.map((detail) => `    ${detail}`)),
			]);
			const hint =
				errors > 0
					? " Run `elyvan sync` to regenerate generated files; restore the other listed files or entries."
					: "";
			io.stdout(
				`${lines.join("\n")}\n\n${errors} error(s), ${warnings} warning(s). Nothing was changed.${hint}\n`,
			);
		}
		return errors > 0 ? 1 : 0;
	},
};
