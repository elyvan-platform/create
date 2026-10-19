import { existsSync, lstatSync, readFileSync, readlinkSync } from "node:fs";
import { join } from "node:path";
import { CliError } from "../errors.js";
import {
	type AiContext,
	type AiOptions,
	changesCheckScript,
	planAiKit,
	selectSkills,
} from "./ai.js";
import type { PlannedFile } from "./plan.js";
import type { AiSection, ProjectManifest } from "./schema.js";

// `elyvan ai sync` (ADR 0017): brings a project's AI kit to a level and set of agents, and to what
// its current units imply (e.g. the stack skills of blocks added later). The kit is planned twice
// from `elyvan.json` — as recorded and as requested — and compared with the files on disk.

export type AiSync = {
	/** Files of the requested kit that do not exist yet. */
	readonly create: readonly PlannedFile[];
	/** Files of the requested kit that exist with other content (local edits or a newer catalogue). */
	readonly differ: readonly { readonly path: string; readonly content: string }[];
	/** Files of the recorded kit, no longer wanted and unchanged since generation: removed. */
	readonly remove: readonly string[];
	/** Files no longer wanted but edited locally: kept and reported. */
	readonly keep: readonly string[];
	readonly addScripts: Readonly<Record<string, string>>;
	readonly removeScripts: readonly string[];
	readonly ai: AiSection;
};

function present(path: string): boolean {
	try {
		lstatSync(path);
		return true;
	} catch {
		return false;
	}
}

/** Whether the file on disk is exactly what the plan writes (a symlink to the same target). */
function matches(dir: string, file: PlannedFile): boolean {
	const path = join(dir, file.path);
	if ("target" in file) {
		return lstatSync(path).isSymbolicLink() && readlinkSync(path) === file.target;
	}
	return lstatSync(path).isFile() && readFileSync(path, "utf8") === file.content;
}

export function planAiSync(
	dir: string,
	manifest: ProjectManifest,
	context: AiContext,
	requested: { readonly level?: AiOptions["level"]; readonly agents?: AiOptions["agents"] },
): AiSync {
	const recorded = manifest.ai;
	if (recorded === null) {
		throw new CliError("The AI kit was never set up in this project.", {
			hint: "Run `elyvan ai init` first.",
		});
	}
	const current: AiOptions = {
		level: recorded.level,
		agents: recorded.agents,
		extraSkills: [],
	};
	// Skills added with `elyvan skills add` are the recorded ones the level and units do not imply.
	const implied = new Set(
		recorded.level === "none" ? [] : selectSkills(manifest, context, current),
	);
	const extraSkills = recorded.skills.filter(
		(name) => !implied.has(name) && context.kit.skills.has(name),
	);
	const before = planAiKit(manifest, context, { ...current, extraSkills });
	const after = planAiKit(manifest, context, {
		level: requested.level ?? recorded.level,
		agents: requested.agents ?? recorded.agents,
		extraSkills,
	});

	const wanted = new Set(after.files.map((file) => file.path));
	const create: PlannedFile[] = [];
	const differ: { path: string; content: string }[] = [];
	for (const file of after.files) {
		if (!present(join(dir, file.path))) {
			create.push(file);
		} else if (!("target" in file) && !matches(dir, file)) {
			differ.push({ path: file.path, content: file.content });
		}
	}
	const remove: string[] = [];
	const keep: string[] = [];
	for (const file of before.files) {
		if (wanted.has(file.path) || !present(join(dir, file.path))) {
			continue;
		}
		(matches(dir, file) ? remove : keep).push(file.path);
	}
	// Scripts the kit no longer needs go, unless they were changed by hand.
	const packageJson = join(dir, "package.json");
	const scripts: unknown = existsSync(packageJson)
		? JSON.parse(readFileSync(packageJson, "utf8")).scripts
		: undefined;
	const removeScripts = Object.entries(changesCheckScript)
		.filter(
			([name, command]) =>
				!(name in after.scripts) &&
				typeof scripts === "object" &&
				scripts !== null &&
				Reflect.get(scripts, name) === command,
		)
		.map(([name]) => name);
	return {
		create,
		differ,
		remove,
		keep,
		addScripts: after.scripts,
		removeScripts,
		ai: after.ai,
	};
}
