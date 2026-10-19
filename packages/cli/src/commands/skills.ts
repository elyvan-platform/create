import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { type Command, writeJson } from "../command.js";
import { selectSkills, skillFiles } from "../engine/ai.js";
import { writeFiles } from "../engine/apply.js";
import { ensureAbsent, readProjectManifest, writeProjectManifest } from "../engine/project.js";
import type { AiSection, ProjectManifest } from "../engine/schema.js";
import { CliError } from "../errors.js";
import { cliVersion } from "../version.js";
import { type Catalogue, confirmChange, loadCatalogue, projectDir } from "./shared.js";

const usage =
	"elyvan skills <list|add|update|remove> [skill...] [--dir <path>] [--yes] [--dry-run]";

function requireKit(manifest: ProjectManifest): AiSection {
	if (manifest.ai === null || manifest.ai.level === "none") {
		throw new CliError("The AI kit is not set up in this project.", {
			hint: "Run `elyvan ai init` first.",
		});
	}
	return manifest.ai;
}

function withSkills(
	manifest: ProjectManifest,
	ai: AiSection,
	skills: readonly string[],
): ProjectManifest {
	return {
		...manifest,
		generator: { cli: cliVersion() },
		ai: { ...ai, skills: [...skills].sort() },
	};
}

function knownSkills(catalogue: Catalogue, names: readonly string[]): void {
	const unknown = names.filter((name) => !catalogue.kit.skills.has(name));
	if (unknown.length > 0) {
		throw new CliError(`Unknown skill: ${unknown.join(", ")}.`, {
			hint: "Run `elyvan skills list`.",
		});
	}
}

export const skillsCommand: Command = {
	name: "skills",
	summary: "List, add, update or remove catalogue skills",
	usage,
	help: `Subcommands:
  list                 Catalogue skills, with what this project has installed
  add <skill...>       Install skills into .agents/skills
  update [skill...]    Bring installed skills up to date with the catalogue (all by default)
  remove <skill...>    Delete installed skills

update and remove change existing files: they ask first, or need --yes without a terminal.
`,
	options: {
		dir: { type: "string" },
		yes: { type: "boolean", short: "y" },
		"dry-run": { type: "boolean" },
	},
	run: async ({ io, json, args, values }) => {
		const [subcommand, ...names] = args;
		const dir = projectDir(io, values);
		const catalogue = loadCatalogue();
		const dryRun = values["dry-run"] === true;

		if (subcommand === "list") {
			const manifest = existsSync(join(dir, "elyvan.json")) ? readProjectManifest(dir) : null;
			const installed = new Set(manifest?.ai?.skills ?? []);
			const recommended = new Set(
				manifest === null
					? []
					: selectSkills(manifest, catalogue, { level: "standard", agents: [], extraSkills: [] }),
			);
			const skills = [...catalogue.kit.skills.values()].map((skill) => ({
				name: skill.name,
				tier: skill.tier,
				description: skill.description,
				installed: installed.has(skill.name),
				recommended: recommended.has(skill.name),
			}));
			if (json) {
				writeJson(io, { skills });
				return;
			}
			const width = Math.max(...skills.map((skill) => skill.name.length));
			io.stdout(
				`${skills
					.map((skill) => {
						const marks = [
							skill.tier,
							...(skill.installed ? ["installed"] : []),
							...(skill.recommended && !skill.installed ? ["recommended"] : []),
						];
						return `${skill.name.padEnd(width)}  [${marks.join(", ")}]\n${" ".repeat(width + 2)}${skill.description}`;
					})
					.join("\n")}\n`,
			);
			return;
		}

		const manifest = readProjectManifest(dir);
		const ai = requireKit(manifest);
		let result: { changed: string[]; skills: string[] };

		if (subcommand === "add") {
			if (names.length === 0) {
				throw new CliError("Name at least one skill to add.", { hint: `Usage: ${usage}` });
			}
			knownSkills(catalogue, names);
			const taken = names.filter((name) => ai.skills.includes(name));
			if (taken.length > 0) {
				throw new CliError(`Already installed: ${taken.join(", ")}.`, {
					hint: "Use `elyvan skills update`.",
				});
			}
			const files = names.flatMap((name) => skillFiles(catalogue.kit, name));
			ensureAbsent(dir, files);
			if (!dryRun) {
				writeFiles(dir, files);
			}
			result = { changed: files.map((file) => file.path), skills: [...ai.skills, ...names] };
		} else if (subcommand === "update") {
			const targets = names.length === 0 ? ai.skills : names;
			knownSkills(catalogue, targets);
			const missing = targets.filter((name) => !ai.skills.includes(name));
			if (missing.length > 0) {
				throw new CliError(`Not installed: ${missing.join(", ")}.`, {
					hint: "Use `elyvan skills add`.",
				});
			}
			const files = targets
				.flatMap((name) => skillFiles(catalogue.kit, name))
				.filter((file) => {
					const path = join(dir, file.path);
					return (
						!("target" in file) &&
						(!existsSync(path) || readFileSync(path, "utf8") !== file.content)
					);
				});
			if (files.length > 0 && !dryRun) {
				await confirmChange(
					io,
					values,
					`Overwrite ${files.length} skill file(s), including any local edits?`,
				);
				for (const file of files) {
					if (!("target" in file)) {
						mkdirSync(dirname(join(dir, file.path)), { recursive: true });
						writeFileSync(join(dir, file.path), file.content);
					}
				}
			}
			result = { changed: files.map((file) => file.path), skills: ai.skills };
		} else if (subcommand === "remove") {
			if (names.length === 0) {
				throw new CliError("Name at least one skill to remove.", { hint: `Usage: ${usage}` });
			}
			const missing = names.filter((name) => !ai.skills.includes(name));
			if (missing.length > 0) {
				throw new CliError(`Not installed: ${missing.join(", ")}.`);
			}
			const paths = names.map((name) => `.agents/skills/${name}`);
			if (!dryRun) {
				await confirmChange(io, values, `Delete ${paths.join(", ")}?`);
				for (const path of paths) {
					rmSync(join(dir, path), { recursive: true, force: true });
				}
			}
			result = { changed: paths, skills: ai.skills.filter((name) => !names.includes(name)) };
		} else {
			throw new CliError(`Unknown subcommand: ${subcommand ?? "(none)"}.`, {
				hint: `Usage: ${usage}`,
			});
		}

		if (!dryRun && subcommand !== "update") {
			writeProjectManifest(dir, withSkills(manifest, ai, result.skills));
		}
		if (json) {
			writeJson(io, { dryRun, changed: result.changed, skills: [...result.skills].sort() });
			return;
		}
		const verb = dryRun ? "Would change" : "Changed";
		io.stdout(
			result.changed.length === 0
				? "Skills are up to date.\n"
				: `${verb} ${result.changed.length} path(s):\n${result.changed.map((path) => `  ${path}`).join("\n")}\n`,
		);
	},
};
