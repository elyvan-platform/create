import { existsSync, lstatSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CliError } from "../errors.js";
import { formatJson } from "./format.js";
import type { PlannedFile } from "./plan.js";
import { type ProjectManifest, projectManifestSchema } from "./schema.js";
import type { Units } from "./units.js";

// Reading and changing an existing generated project (ADR 0010, decision 7): new files are created
// exclusively, `package.json` only gains scripts, and `elyvan.json` is rewritten.

/** Reads and validates `elyvan.json` in `dir`. */
export function readProjectManifest(dir: string): ProjectManifest {
	const file = join(dir, "elyvan.json");
	if (!existsSync(file)) {
		throw new CliError(`No elyvan.json in ${dir}.`, {
			hint: "Run the command in the root of a project created by elyvan, or pass --dir.",
		});
	}
	let json: unknown;
	try {
		json = JSON.parse(readFileSync(file, "utf8"));
	} catch (error) {
		throw new CliError(
			`${file} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
		);
	}
	const result = projectManifestSchema.safeParse(json);
	if (!result.success) {
		const issues = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
		throw new CliError(`${file} is invalid: ${issues.join("; ")}`, {
			hint: "Fix the file by hand or restore it from version control.",
		});
	}
	return result.data;
}

export function writeProjectManifest(dir: string, manifest: ProjectManifest): void {
	writeFileSync(join(dir, "elyvan.json"), formatJson(manifest));
}

/** Throws listing every planned path that already exists in `dir`. */
export function ensureAbsent(dir: string, files: readonly PlannedFile[]): void {
	const existing = files
		.map((file) => file.path)
		.filter((path) => {
			try {
				lstatSync(join(dir, path));
				return true;
			} catch {
				return false;
			}
		});
	if (existing.length > 0) {
		throw new CliError(`These files already exist: ${existing.join(", ")}.`, {
			hint: "Nothing was written. Move or remove them, then run the command again.",
		});
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The root `package.json` with `scripts` added; a different command under a taken name is a conflict. */
export function withScripts(dir: string, scripts: Readonly<Record<string, string>>): string | null {
	if (Object.keys(scripts).length === 0) {
		return null;
	}
	const file = join(dir, "package.json");
	const manifest: unknown = JSON.parse(readFileSync(file, "utf8"));
	if (!isRecord(manifest)) {
		throw new CliError(`${file} is not a JSON object.`);
	}
	const current = isRecord(manifest.scripts) ? manifest.scripts : {};
	for (const [name, command] of Object.entries(scripts)) {
		if (current[name] !== undefined && current[name] !== command) {
			throw new CliError(`package.json already has a "${name}" script with another command.`, {
				hint: `Rename it, then run the command again (it needs "${name}": "${command}").`,
			});
		}
	}
	return formatJson({ ...manifest, scripts: { ...current, ...scripts } });
}

/** `package.json` text without the named scripts. */
export function withoutScripts(text: string, names: readonly string[]): string {
	if (names.length === 0) {
		return text;
	}
	const manifest: unknown = JSON.parse(text);
	if (!isRecord(manifest) || !isRecord(manifest.scripts)) {
		return text;
	}
	const scripts = Object.fromEntries(
		Object.entries(manifest.scripts).filter(([name]) => !names.includes(name)),
	);
	return formatJson({ ...manifest, scripts });
}

/** A script to run in one app once dependencies are installed. */
export type AfterInstallStep = {
	readonly app: string;
	readonly path: string;
	readonly script: string;
};

/**
 * The `afterInstall` scripts of the app blocks in `manifest` that `previous` did not have, per
 * app and in block order, without repeats (e.g. `db:generate` once per app).
 */
export function afterInstallSteps(
	manifest: ProjectManifest,
	units: Units,
	previous: ProjectManifest | null = null,
): AfterInstallStep[] {
	const had = new Set((previous?.blocks ?? []).map((block) => `${block.app ?? ""}:${block.id}`));
	const steps: AfterInstallStep[] = [];
	for (const block of manifest.blocks) {
		if (block.target !== "app" || block.app === undefined || had.has(`${block.app}:${block.id}`)) {
			continue;
		}
		const app = manifest.apps.find((entry) => entry.name === block.app);
		for (const script of units.blocks.get(block.id)?.afterInstall ?? []) {
			if (
				app !== undefined &&
				!steps.some((step) => step.app === app.name && step.script === script)
			) {
				steps.push({ app: app.name, path: app.path, script });
			}
		}
	}
	return steps;
}

/** How to run a step by hand from the project root. */
export function describeStep(step: AfterInstallStep): string {
	return step.path === "." ? `pnpm ${step.script}` : `pnpm -C ${step.path} ${step.script}`;
}
