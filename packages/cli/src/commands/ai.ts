import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Command, writeJson } from "../command.js";
import { planAiKit } from "../engine/ai.js";
import { writeFiles } from "../engine/apply.js";
import {
	ensureAbsent,
	readProjectManifest,
	withScripts,
	writeProjectManifest,
} from "../engine/project.js";
import { type Agent, type AiLevel, agents, aiLevels } from "../engine/schema.js";
import { CliError } from "../errors.js";
import { cliVersion } from "../version.js";
import { loadCatalogue, projectDir, stringList } from "./shared.js";

const usage =
	"elyvan ai init [--level none|standard|full] [--agent <id>]... [--skill <id>]... [--dir <path>]";

function isLevel(value: string): value is AiLevel {
	return aiLevels.some((level) => level === value);
}

function isAgent(value: string): value is Agent {
	return agents.some((agent) => agent === value);
}

export const aiCommand: Command = {
	name: "ai",
	summary: "Set up the AI development kit in an existing project",
	usage,
	help: `Options:
  --level <none|standard|full>  Governance level (default: standard)
  --agent <id>                  claude-code, codex or copilot; repeatable (default: all three)
  --skill <id>                  Extra catalogue skill (e.g. spec-review); repeatable
  --dir <path>                  Project directory (default: current directory)
  -y, --yes                     Accept defaults instead of asking
  --dry-run                     Print the planned files without writing anything
`,
	options: {
		level: { type: "string" },
		agent: { type: "string", multiple: true },
		skill: { type: "string", multiple: true },
		dir: { type: "string" },
		yes: { type: "boolean", short: "y" },
		"dry-run": { type: "boolean" },
	},
	run: async ({ io, json, args, values }) => {
		const [subcommand, ...rest] = args;
		if (subcommand !== "init" || rest.length > 0) {
			throw new CliError(
				subcommand === "sync"
					? "`elyvan ai sync` is not available yet."
					: `Unexpected arguments: ${args.join(" ") || "(none)"}`,
				{ hint: `Usage: ${usage}` },
			);
		}
		const dir = projectDir(io, values);
		const manifest = readProjectManifest(dir);
		if (manifest.ai !== null && manifest.ai.level !== "none") {
			throw new CliError(`The AI kit is already set up (level ${manifest.ai.level}).`, {
				hint: "Use `elyvan skills add|update|remove` to change skills.",
			});
		}
		let level: AiLevel = "standard";
		if (typeof values.level === "string") {
			if (!isLevel(values.level)) {
				throw new CliError(`Invalid --level ${values.level}.`, {
					hint: "Use none, standard or full.",
				});
			}
			level = values.level;
		} else if (values.yes !== true && io.prompter !== null) {
			try {
				level = await io.prompter.select(
					"Governance level",
					[
						{
							value: "standard",
							label: "Standard — AGENTS.md, adapters, instructions, stack skills, lessons",
						},
						{
							value: "full",
							label: "Full — standard + journal, change reports, product approval, readiness gates",
						},
						{ value: "none", label: "None" },
					],
					"standard",
				);
			} finally {
				io.prompter.close();
			}
		}
		const requested = stringList(values.agent);
		const unknown = requested.filter((agent) => !isAgent(agent));
		if (unknown.length > 0) {
			throw new CliError(`Unknown agent: ${unknown.join(", ")}.`, {
				hint: `Agents: ${agents.join(", ")}.`,
			});
		}
		const selected =
			requested.length === 0 ? [...agents] : agents.filter((agent) => requested.includes(agent));

		const catalogue = loadCatalogue();
		const plan = planAiKit(manifest, catalogue, {
			level,
			agents: selected,
			extraSkills: stringList(values.skill),
		});
		const updated = { ...manifest, generator: { cli: cliVersion() }, ai: plan.ai };
		const packageJson = withScripts(dir, plan.scripts);
		const changed = ["elyvan.json", ...(packageJson === null ? [] : ["package.json"])];
		ensureAbsent(dir, plan.files);

		if (values["dry-run"] !== true) {
			writeFiles(dir, plan.files);
			if (packageJson !== null) {
				writeFileSync(join(dir, "package.json"), packageJson);
			}
			writeProjectManifest(dir, updated);
		}
		const created = plan.files.map((file) => file.path);
		if (json) {
			writeJson(io, {
				directory: dir,
				dryRun: values["dry-run"] === true,
				ai: plan.ai,
				created,
				changed,
			});
			return;
		}
		const verb = values["dry-run"] === true ? "Would set up" : "Set up";
		io.stdout(
			[
				`${verb} the AI kit (${level}) for ${selected.join(", ")} in ${dir}: ${created.length} files created, ${changed.join(" and ")} updated.`,
				...created.map((path) => `  + ${path}`),
				"",
			].join("\n"),
		);
	},
};
