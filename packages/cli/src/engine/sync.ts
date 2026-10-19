import { existsSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { engineOwned, specFromManifest } from "./add.js";
import { type PlanContext, type PlannedFile, planProject } from "./plan.js";
import type { ProjectManifest } from "./schema.js";

// `elyvan sync` (ADR 0018): brings the engine-owned files back in line with `elyvan.json` and this
// CLI — after an upgrade of elyvan, or a file deleted or edited by mistake. Nothing else is touched.

export type Regeneration = {
	/** Engine-owned files the project lacks. */
	readonly create: readonly PlannedFile[];
	/** Engine-owned files whose content differs from what the engine produces now. */
	readonly rewrite: readonly { readonly path: string; readonly content: string }[];
	/** App directories whose environment schema changes (`pnpm env:example` must run there). */
	readonly envExample: readonly string[];
};

/** Plans the regeneration of the project in `dir`. Nothing is written. */
export function planRegeneration(
	dir: string,
	manifest: ProjectManifest,
	context: PlanContext,
): Regeneration {
	const plan = planProject(specFromManifest(manifest), context);
	const create: PlannedFile[] = [];
	const rewrite: { path: string; content: string }[] = [];
	for (const file of plan.files) {
		if ("target" in file || !engineOwned(file.path)) {
			continue;
		}
		const target = join(dir, file.path);
		if (!existsSync(target)) {
			create.push(file);
		} else if (readFileSync(target, "utf8") !== file.content) {
			rewrite.push({ path: file.path, content: file.content });
		}
	}
	const envExample = [...create, ...rewrite]
		.filter((file) => file.path.endsWith("src/env/index.ts"))
		.map((file) => posix.dirname(posix.dirname(posix.dirname(file.path))));
	return { create, rewrite, envExample };
}
