import { lstatSync, statSync } from "node:fs";
import { join, posix } from "node:path";
import {
	type Plan,
	type PlanContext,
	type PlannedFile,
	type ProjectSpec,
	planProject,
} from "./plan.js";

// Plans `elyvan init` (ADR 0027): the files of a project that is created in a repository that
// already exists. Nothing is written or edited here; paths that exist are reported as conflicts.

export type InitPlan = {
	readonly plan: Plan;
	/** Files that can be created; empty when there are conflicts. */
	readonly create: readonly PlannedFile[];
	/** Planned paths that already exist in the directory. */
	readonly conflicts: readonly string[];
	/** `elyvan.json` exists: the repository is already a project. */
	readonly initialised: boolean;
};

function exists(path: string): boolean {
	try {
		lstatSync(path);
		return true;
	} catch {
		return false;
	}
}

/** The planned path itself, or an ancestor that exists but is not a directory (it blocks the path). */
function blockedBy(dir: string, path: string): string | null {
	const parts = path.split("/");
	for (let end = 1; end < parts.length; end += 1) {
		const ancestor = parts.slice(0, end).join("/");
		try {
			if (!statSync(join(dir, ancestor)).isDirectory()) {
				return ancestor;
			}
		} catch {
			// Missing: it will be created.
		}
	}
	return exists(join(dir, path)) ? path : null;
}

export function planInit(dir: string, spec: ProjectSpec, context: PlanContext): InitPlan {
	const plan = planProject(spec, context);
	// `.git` is never planned, so it never conflicts.
	const conflicts = [
		...new Set(
			plan.files
				.map((file) => blockedBy(dir, posix.normalize(file.path)))
				.filter((path): path is string => path !== null),
		),
	];
	return {
		plan,
		create: conflicts.length === 0 ? plan.files : [],
		conflicts,
		initialised: exists(join(dir, "elyvan.json")),
	};
}
