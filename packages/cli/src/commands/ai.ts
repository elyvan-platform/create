import { readdirSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { type Command, type CommandContext, type CommandValues, writeJson } from "../command.js";
import { planAiKit } from "../engine/ai.js";
import { planAiSync } from "../engine/ai-sync.js";
import { writeFiles } from "../engine/apply.js";
import {
	ensureAbsent,
	readProjectManifest,
	withoutScripts,
	withScripts,
	writeProjectManifest,
} from "../engine/project.js";
import { type Agent, type AiLevel, agents, aiLevels } from "../engine/schema.js";
import { CliError } from "../errors.js";
import { cliVersion } from "../version.js";
import { confirmChange, loadCatalogue, projectDir, stringList } from "./shared.js";

const usage =
	"elyvan ai init|sync [--level none|standard|full] [--agent <id>]... [--skill <id>]... [--dir <path>]";

function isLevel(value: string): value is AiLevel {
	return aiLevels.some((level) => level === value);
}

function isAgent(value: string): value is Agent {
	return agents.some((agent) => agent === value);
}

function requestedLevel(value: unknown): AiLevel | undefined {
	if (typeof value !== "string") {
		return undefined;
	}
	if (!isLevel(value)) {
		throw new CliError(`Invalid --level ${value}.`, { hint: "Use none, standard or full." });
	}
	return value;
}

function requestedAgents(value: CommandValues[string]): Agent[] | undefined {
	const requested = stringList(value);
	if (requested.length === 0) {
		return undefined;
	}
	const unknown = requested.filter((agent) => !isAgent(agent));
	if (unknown.length > 0) {
		throw new CliError(`Unknown agent: ${unknown.join(", ")}.`, {
			hint: `Agents: ${agents.join(", ")}.`,
		});
	}
	return agents.filter((agent) => requested.includes(agent));
}

/** Removes `path` and then every parent folder left empty, up to `dir`. */
function removeWithEmptyParents(dir: string, path: string): void {
	unlinkSync(join(dir, path));
	let parent = dirname(path);
	while (parent !== "." && readdirSync(join(dir, parent)).length === 0) {
		rmdirSync(join(dir, parent));
		parent = dirname(parent);
	}
}

async function sync({
	io,
	json,
	values,
}: Pick<CommandContext, "io" | "json" | "values">): Promise<undefined> {
	if (values.skill !== undefined) {
		throw new CliError("--skill is for `ai init`.", { hint: "Use `elyvan skills add`." });
	}
	const dir = projectDir(io, values);
	const manifest = readProjectManifest(dir);
	const level = requestedLevel(values.level);
	let selected = requestedAgents(values.agent);
	// A kit at level none records no agents; raising it defaults to all three.
	if (selected === undefined && manifest.ai?.agents.length === 0 && level !== undefined) {
		selected = [...agents];
	}
	const catalogue = loadCatalogue();
	const plan = planAiSync(dir, manifest, catalogue, {
		...(level === undefined ? {} : { level }),
		...(selected === undefined ? {} : { agents: selected }),
	});
	const dryRun = values["dry-run"] === true;
	const overwrite = values.overwrite === true ? plan.differ : [];
	if (!dryRun) {
		if (plan.remove.length > 0 || overwrite.length > 0) {
			await confirmChange(
				io,
				values,
				[
					plan.remove.length > 0 ? `Delete ${plan.remove.length} unchanged kit file(s)` : "",
					overwrite.length > 0 ? `overwrite ${overwrite.length} file(s) that differ` : "",
				]
					.filter((part) => part !== "")
					.join(" and ")
					.replace(/^./, (letter) => letter.toUpperCase())
					.concat("?"),
			);
		}
		writeFiles(dir, plan.create);
		for (const file of overwrite) {
			writeFileSync(join(dir, file.path), file.content);
		}
		for (const path of plan.remove) {
			removeWithEmptyParents(dir, path);
		}
		const packageJson = withoutScripts(
			withScripts(dir, plan.addScripts) ?? readFileSync(join(dir, "package.json"), "utf8"),
			plan.removeScripts,
		);
		writeFileSync(join(dir, "package.json"), packageJson);
		writeProjectManifest(dir, { ...manifest, generator: { cli: cliVersion() }, ai: plan.ai });
	}
	const created = plan.create.map((file) => file.path);
	const replaced = overwrite.map((file) => file.path);
	const differ = plan.differ.map((file) => file.path).filter((path) => !replaced.includes(path));
	if (json) {
		writeJson(io, {
			directory: dir,
			dryRun,
			ai: plan.ai,
			created,
			overwritten: replaced,
			removed: plan.remove,
			kept: plan.keep,
			differ,
		});
		return;
	}
	const section = (title: string, mark: string, paths: readonly string[]) =>
		paths.length === 0 ? [] : [title, ...paths.map((path) => `  ${mark} ${path}`)];
	io.stdout(
		[
			`${dryRun ? "Would sync" : "Synced"} the AI kit (${plan.ai.level}${plan.ai.agents.length > 0 ? `, ${plan.ai.agents.join(", ")}` : ""}) in ${dir}.`,
			...section("Created:", "+", created),
			...section("Overwritten:", "~", replaced),
			...section("Removed (unchanged):", "-", plan.remove),
			...section("Kept (edited by hand; delete them if no longer needed):", "!", plan.keep),
			...section("Differ from the catalogue (pass --overwrite to replace):", "!", differ),
			"",
		].join("\n"),
	);
}

export const aiCommand: Command = {
	name: "ai",
	summary: "Set up the AI development kit, or bring it up to date",
	usage,
	help: `Subcommands:
  init   Set up the kit in a project that has none
  sync   Change the level or agents, and add what the project's apps and blocks now imply

Options:
  --level <none|standard|full>  Governance level (init default: standard; sync: unchanged)
  --agent <id>                  claude-code, codex or copilot; repeatable (init default: all
                                three; sync: unchanged)
  --skill <id>                  Extra catalogue skill (init only); repeatable
  --overwrite                   sync: also replace kit files that differ (asks first)
  --dir <path>                  Project directory (default: current directory)
  -y, --yes                     Accept defaults, or confirm without asking
  --dry-run                     Print the planned changes without writing anything

sync never deletes or replaces a file edited by hand without --overwrite: it removes kit files
that are no longer wanted only when they are unchanged, and lists the others.
`,
	options: {
		level: { type: "string" },
		agent: { type: "string", multiple: true },
		skill: { type: "string", multiple: true },
		dir: { type: "string" },
		yes: { type: "boolean", short: "y" },
		overwrite: { type: "boolean" },
		"dry-run": { type: "boolean" },
	},
	run: async ({ io, json, args, values }) => {
		const [subcommand, ...rest] = args;
		if ((subcommand !== "init" && subcommand !== "sync") || rest.length > 0) {
			throw new CliError(`Unexpected arguments: ${args.join(" ") || "(none)"}`, {
				hint: `Usage: ${usage}`,
			});
		}
		if (subcommand === "sync") {
			return sync({ io, json, values });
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
