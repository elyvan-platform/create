import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Command, writeJson } from "../command.js";
import { writeFiles } from "../engine/apply.js";
import { readProjectManifest, writeProjectManifest } from "../engine/project.js";
import { planRegeneration } from "../engine/sync.js";
import { CliError } from "../errors.js";
import { cliVersion } from "../version.js";
import { confirmChange, loadCatalogue, projectDir } from "./shared.js";

const usage = "elyvan sync [--dir <path>] [--yes] [--dry-run]";

export const syncCommand: Command = {
	name: "sync",
	summary: "Regenerate the files elyvan owns from elyvan.json",
	usage,
	help: `Options:
  --dir <path>   Project directory (default: current directory)
  -y, --yes      Rewrite files that differ without asking
  --dry-run      Print the planned changes without writing anything

Only engine-owned files are touched: docker-compose.yml, the CI workflow, docs/development.md,
src/env/index.ts, src/instrument.ts and .railway/services.ts. Missing ones are created; ones that
differ (an older elyvan, or edits by hand) are rewritten after confirmation. When files change,
elyvan.json records this elyvan's version. Use the AI kit's \`elyvan ai sync\` for kit files.
`,
	options: {
		dir: { type: "string" },
		yes: { type: "boolean", short: "y" },
		"dry-run": { type: "boolean" },
	},
	run: async ({ io, json, args, values }) => {
		if (args.length > 0) {
			throw new CliError(`Unexpected argument: ${args[0]}`, { hint: `Usage: ${usage}` });
		}
		const dir = projectDir(io, values);
		const manifest = readProjectManifest(dir);
		const plan = planRegeneration(dir, manifest, {
			...loadCatalogue(),
			cliVersion: cliVersion(),
		});
		const dryRun = values["dry-run"] === true;
		const changed = plan.create.length > 0 || plan.rewrite.length > 0;
		// elyvan.json records the CLI that last generated the files.
		const manifestUpdate = changed && manifest.generator.cli !== cliVersion();
		if (!dryRun && changed) {
			if (plan.rewrite.length > 0) {
				await confirmChange(
					io,
					values,
					`Rewrite ${plan.rewrite.length} generated file(s) that differ (edits by hand are lost)?`,
				);
			}
			writeFiles(dir, plan.create);
			for (const file of plan.rewrite) {
				writeFileSync(join(dir, file.path), file.content);
			}
			if (manifestUpdate) {
				writeProjectManifest(dir, { ...manifest, generator: { cli: cliVersion() } });
			}
		}
		const created = plan.create.map((file) => file.path);
		const rewritten = plan.rewrite.map((file) => file.path);
		const updated = manifestUpdate ? ["elyvan.json"] : [];
		const pending = plan.envExample.map((app) =>
			app === "." ? "run `pnpm env:example`" : `run \`pnpm env:example\` in ${app}`,
		);
		if (json) {
			writeJson(io, { directory: dir, dryRun, created, rewritten, updated, pending });
			return;
		}
		io.stdout(
			[
				changed
					? `${dryRun ? "Would regenerate" : "Regenerated"} ${created.length + rewritten.length} file(s) in ${dir}.`
					: `Generated files are up to date in ${dir}.`,
				...created.map((path) => `  + ${path}`),
				...rewritten.map((path) => `  ~ ${path}`),
				...updated.map((path) => `  ~ ${path} (generator version)`),
				...(pending.length === 0 ? [] : ["", "Next:", ...pending.map((step) => `  ${step}`)]),
				"",
			].join("\n"),
		);
	},
};
