import { lstatSync } from "node:fs";
import { join } from "node:path";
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

export function planInit(dir: string, spec: ProjectSpec, context: PlanContext): InitPlan {
	const plan = planProject(spec, context);
	// `.git` is never planned, so it never conflicts.
	const conflicts = plan.files.map((file) => file.path).filter((path) => exists(join(dir, path)));
	return {
		plan,
		create: conflicts.length === 0 ? plan.files : [],
		conflicts,
		initialised: exists(join(dir, "elyvan.json")),
	};
}
