import { existsSync, lstatSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { CliError } from "../errors.js";
import { developmentDocPath } from "./development.js";
import { formatJson } from "./format.js";
import {
	genericPackageBlock,
	type PlanContext,
	type PlannedFile,
	type ProjectSpec,
	planProject,
} from "./plan.js";
import { productionComposePath } from "./production.js";
import type { ProjectManifest } from "./schema.js";

// `elyvan add` (ADR 0002: `add` takes the same path as `create`). The project is planned twice
// from its manifest — as it is and with the addition — and only the difference is applied: new
// files are created, structured files get structured edits, and anything else that would change
// is left untouched and reported.

export type Addition = {
	/** Files to create; none of them may exist. */
	readonly create: readonly PlannedFile[];
	/** Existing files rewritten by structured edits (`package.json`, catalog, env index). */
	readonly update: readonly { readonly path: string; readonly content: string }[];
	/** Existing files the addition would change but `add` never edits; review them by hand. */
	readonly skipped: readonly string[];
	/** App directories whose `.env.example` must be regenerated (`pnpm env:example`). */
	readonly envExample: readonly string[];
	readonly manifest: ProjectManifest;
};

/** The specification that reproduces a project from its manifest. */
export function specFromManifest(manifest: ProjectManifest): ProjectSpec {
	return {
		name: manifest.name,
		shape: manifest.shape,
		scope: manifest.scope,
		apps: manifest.apps.map((app) => ({
			name: app.name,
			template: app.template,
			blocks: manifest.blocks
				.filter((block) => block.target === "app" && block.app === app.name)
				.map((block) => block.id),
		})),
		blocks: [
			...manifest.blocks.filter((block) => block.target === "project").map((block) => block.id),
			...manifest.packages
				.map((entry) => entry.block)
				.filter((block) => block !== genericPackageBlock),
		],
		packages: manifest.packages
			.filter((entry) => entry.block === genericPackageBlock)
			.map((entry) => entry.name),
		...(manifest.ai === null
			? {}
			: {
					ai: {
						level: manifest.ai.level,
						agents: manifest.ai.agents,
						extraSkills: manifest.ai.skills,
					},
				}),
	};
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function section(document: unknown, key: string): Record<string, unknown> {
	const value = isRecord(document) ? document[key] : undefined;
	return isRecord(value) ? value : {};
}

/** Applies what changed between two generated `package.json` files to the one on disk. */
function editPackageJson(path: string, before: string, after: string, disk: string): string {
	const old: unknown = JSON.parse(before);
	const next: unknown = JSON.parse(after);
	const current: unknown = JSON.parse(disk);
	if (!isRecord(current)) {
		throw new CliError(`${path} is not a JSON object.`);
	}
	const result: Record<string, unknown> = { ...current };
	for (const key of ["scripts", "dependencies", "devDependencies"]) {
		const wanted = section(next, key);
		const previous = section(old, key);
		const present = { ...section(current, key) };
		let changed = false;
		for (const [name, value] of Object.entries(wanted)) {
			if (previous[name] === value || present[name] === value) {
				continue;
			}
			if (present[name] !== undefined && present[name] !== previous[name]) {
				throw new CliError(
					`${path}: "${key}.${name}" was changed by hand; the addition needs "${String(value)}".`,
					{
						hint: "Nothing was written. Restore the entry or remove it, then run the command again.",
					},
				);
			}
			present[name] = value;
			changed = true;
		}
		if (changed) {
			result[key] = present;
		}
	}
	return formatJson(result);
}

function sectionEntries(text: string, section: string): Map<string, string> {
	const entries = new Map<string, string>();
	const lines = text.split("\n");
	const start = lines.indexOf(`${section}:`);
	if (start < 0) {
		return entries;
	}
	for (const line of lines.slice(start + 1)) {
		const entry = /^ {2}("?)([^":]+)\1:\s*(\S+)\s*$/.exec(line);
		if (entry === null || entry[2] === undefined || entry[3] === undefined) {
			break;
		}
		entries.set(entry[2], entry[3]);
	}
	return entries;
}

/** Adds the entries of `section` that the new plan has and the old one did not, keeping it sorted. */
function editSection(section: string, before: string, after: string, disk: string): string {
	const old = sectionEntries(before, section);
	const present = sectionEntries(disk, section);
	const lines: string[] = [];
	for (const [name, value] of sectionEntries(after, section)) {
		if (!old.has(name) && !present.has(name)) {
			lines.push(
				`  ${/^[a-z0-9][a-z0-9._-]*$/.test(name) ? name : JSON.stringify(name)}: ${value}`,
			);
		}
	}
	if (lines.length === 0) {
		return disk;
	}
	const all = disk.replace(/\n*$/, "").split("\n");
	const start = all.indexOf(`${section}:`);
	if (start < 0) {
		return `${all.join("\n")}\n\n${section}:\n${lines.join("\n")}\n`;
	}
	let end = start + 1;
	while (end < all.length && /^ {2}\S/.test(all[end] ?? "")) {
		end += 1;
	}
	const sortKey = (line: string): string => line.trim().replace(/^"/, "");
	const block = [...all.slice(start + 1, end), ...lines].sort((left, right) =>
		sortKey(left) < sortKey(right) ? -1 : 1,
	);
	all.splice(start + 1, end - start - 1, ...block);
	return `${all.join("\n")}\n`;
}

/** Adds missing `allowBuilds` and catalog entries to the `pnpm-workspace.yaml` on disk. */
function editWorkspace(before: string, after: string, disk: string): string {
	return editSection("catalog", before, after, editSection("allowBuilds", before, after, disk));
}

/** Files the engine generates in full and may rewrite (ADR 0002, rule 3). */
export function engineOwned(path: string): boolean {
	return (
		path.endsWith("src/env/index.ts") ||
		path.endsWith("src/env/public.ts") ||
		path.endsWith("src/instrument.ts") ||
		path.endsWith("src/app/globals.css") ||
		path.endsWith("src/providers.tsx") ||
		path === "docker-compose.yml" ||
		path === productionComposePath ||
		path === developmentDocPath ||
		path === ".github/workflows/ci.yml" ||
		path === ".railway/services.ts"
	);
}

function exists(path: string): boolean {
	try {
		lstatSync(path);
		return true;
	} catch {
		return false;
	}
}

/** Plans `change` against the project in `dir`. Nothing is written. */
export function planAddition(
	dir: string,
	manifest: ProjectManifest,
	change: (spec: ProjectSpec) => ProjectSpec,
	context: PlanContext,
): Addition {
	const before = specFromManifest(manifest);
	const oldPlan = planProject(before, context);
	const newPlan = planProject(change(before), context);
	const oldFiles = new Map(oldPlan.files.map((file) => [file.path, file]));

	const create: PlannedFile[] = [];
	const update: { path: string; content: string }[] = [];
	const skipped: string[] = [];
	const envExample: string[] = [];
	for (const file of newPlan.files) {
		const previous = oldFiles.get(file.path);
		const target = join(dir, file.path);
		if (previous === undefined) {
			if (exists(target)) {
				throw new CliError(`${file.path} already exists.`, {
					hint: "Nothing was written. Move or remove it, then run the command again.",
				});
			}
			create.push(file);
			continue;
		}
		if ("target" in file || "target" in previous) {
			continue;
		}
		// A generated file the project lacks (deleted, or added by a newer elyvan) is recreated,
		// even when this addition does not change it.
		if (engineOwned(file.path) && !existsSync(target)) {
			create.push(file);
			continue;
		}
		if (previous.content === file.content) {
			continue;
		}
		const name = posix.basename(file.path);
		if (file.path === "elyvan.json") {
			continue;
		}
		if (!existsSync(target)) {
			skipped.push(file.path);
		} else if (name === "package.json") {
			update.push({
				path: file.path,
				content: editPackageJson(
					file.path,
					previous.content,
					file.content,
					readFileSync(target, "utf8"),
				),
			});
		} else if (file.path === "pnpm-workspace.yaml") {
			update.push({
				path: file.path,
				content: editWorkspace(previous.content, file.content, readFileSync(target, "utf8")),
			});
		} else if (engineOwned(file.path)) {
			update.push({ path: file.path, content: file.content });
		} else if (name === ".env.example") {
			envExample.push(posix.dirname(file.path));
		} else {
			skipped.push(file.path);
		}
	}
	if (create.length === 0 && update.length === 0) {
		throw new CliError("Nothing to add: the project already has it.");
	}
	return { create, update, skipped, envExample, manifest: newPlan.manifest };
}
