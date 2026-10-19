import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CliError } from "../errors.js";
import type { Kit, Prompt } from "./kit.js";
import type { PlannedFile } from "./plan.js";
import { listFiles, outputPath, render } from "./render.js";
import type { Agent, AiLevel, AiSection, ProjectManifest, VersionMatrix } from "./schema.js";
import { agents as allAgents } from "./schema.js";
import type { Units } from "./units.js";

// Plans the AI kit of a project (ADR 0010) from its manifest: skills, governance files, area
// instructions and agent adapters. Used by `create` and by `ai init` on existing projects.

export type AiOptions = {
	readonly level: AiLevel;
	readonly agents: readonly Agent[];
	/** Catalogue skills requested on top of those the level and the units bring. */
	readonly extraSkills: readonly string[];
};

export type AiContext = {
	readonly units: Units;
	readonly kit: Kit;
	readonly versions: VersionMatrix;
};

export type AiPlan = {
	readonly files: readonly PlannedFile[];
	/** Scripts added to the root `package.json`. */
	readonly scripts: Readonly<Record<string, string>>;
	readonly ai: AiSection;
};

export const changesCheckScript = { "changes:check": "node scripts/validate-change-reports.ts" };

/** Skills a project gets: those of its units, every process skill at `full`, and extras. */
export function selectSkills(
	manifest: ProjectManifest,
	context: AiContext,
	options: AiOptions,
): string[] {
	const { units, kit } = context;
	const selected = new Set<string>(options.extraSkills);
	const unitIds = [
		...manifest.blocks.map((block) => block.id),
		...manifest.packages.map((entry) => entry.block),
	];
	const used = [
		units.base,
		units.shapes.get(manifest.shape),
		...manifest.apps.map((app) => units.apps.get(app.template)),
		...unitIds.map((id) => units.blocks.get(id)),
	];
	for (const unit of used) {
		for (const name of unit?.skills ?? []) {
			selected.add(name);
		}
	}
	if (options.level === "full") {
		for (const skill of kit.skills.values()) {
			if (skill.tier === "process") {
				selected.add(skill.name);
			}
		}
	}
	for (const name of selected) {
		if (!kit.skills.has(name)) {
			throw new CliError(`Unknown skill: ${name}.`, {
				hint: `Available skills: ${[...kit.skills.keys()].join(", ")}.`,
			});
		}
	}
	return [...selected].sort();
}

/** Files of one catalogue skill, at `.agents/skills/<name>/`. */
export function skillFiles(kit: Kit, name: string): PlannedFile[] {
	const skill = kit.skills.get(name);
	if (skill === undefined) {
		throw new CliError(`Unknown skill: ${name}.`);
	}
	return listFiles(skill.dir).map((file) => ({
		path: `.agents/skills/${name}/${file}`,
		content: readFileSync(join(skill.dir, file), "utf8"),
	}));
}

function substitute(text: string, values: Readonly<Record<string, string>>): string {
	return text.replace(/\{\{\s*([A-Za-z]+)\s*\}\}/g, (match, name: string) => values[name] ?? match);
}

function saveInstruction(prompt: Prompt): string {
	if (prompt.output === "stdout") {
		return "Reply with the result in Markdown; do not create a file.";
	}
	const path = substitute(prompt.output, {
		slug: "<slug>",
		date: "<YYYY-MM-DD>",
		number: "<NNNN>",
	});
	const notes = [
		"`<slug>` is a short kebab-case name",
		...(prompt.output.includes("{{date}}") ? ["`<YYYY-MM-DD>` is today"] : []),
		...(prompt.output.includes("{{number}}")
			? ["`<NNNN>` is the next free four-digit number in that folder"]
			: []),
	];
	return `Save it as \`${path}\`, where ${notes.join(", ")}. Never overwrite an existing file.`;
}

function commandBody(prompt: Prompt, input: string): string {
	const template = substitute(prompt.template, { title: "<title>", date: "<YYYY-MM-DD>" }).trim();
	return [
		substitute(prompt.instructions, { input }),
		"",
		saveInstruction(prompt),
		"",
		"Use this structure:",
		"",
		"```markdown",
		template,
		"```",
		"",
	].join("\n");
}

/** `.claude/commands/<id>.md`. */
export function claudeCommand(prompt: Prompt): string {
	return [
		"---",
		`description: ${JSON.stringify(prompt.description)}`,
		`argument-hint: ${JSON.stringify(`<${prompt.argument}>`)}`,
		"---",
		"",
		commandBody(prompt, "$ARGUMENTS"),
	].join("\n");
}

/** `.github/prompts/<id>.prompt.md`. */
export function copilotPrompt(prompt: Prompt): string {
	return [
		"---",
		`description: ${JSON.stringify(prompt.description)}`,
		`argument-hint: ${JSON.stringify(`<${prompt.argument}>`)}`,
		"agent: agent",
		"---",
		"",
		commandBody(prompt, `\${input:subject:${prompt.argument}}`),
	].join("\n");
}

/** The document `elyvan new` writes: its path (`null` for stdout) and content. */
export function renderDocument(
	prompt: Prompt,
	values: {
		readonly title: string;
		readonly date: string;
		readonly slug: string;
		readonly number: string;
	},
): { readonly path: string | null; readonly content: string } {
	return {
		path: prompt.output === "stdout" ? null : substitute(prompt.output, values),
		content: `${substitute(prompt.template, values).trim()}\n`,
	};
}

function projectSummary(manifest: ProjectManifest, units: Units): string {
	if (manifest.shape === "single") {
		const app = manifest.apps[0];
		const title = app === undefined ? "" : (units.apps.get(app.template)?.title ?? app.template);
		return `A single-app project: one ${title} app at the repository root.`;
	}
	return `A pnpm + Turborepo monorepo: apps in \`apps/\`, internal packages in \`packages/\` under the \`${manifest.scope}\` scope.`;
}

function appsTable(manifest: ProjectManifest, units: Units): string {
	const rows = [
		...manifest.apps.map(
			(app) =>
				`| \`${app.path}\` | ${app.name} | ${units.apps.get(app.template)?.title ?? app.template} app |`,
		),
		...manifest.packages.map(
			(entry) =>
				`| \`${entry.path}\` | ${entry.name} | ${units.blocks.get(entry.block)?.title ?? entry.block} |`,
		),
	];
	return ["| Path | Name | Contents |", "|---|---|---|", ...rows].join("\n");
}

/** Plans every AI kit file for `manifest` at `options.level`. */
export function planAiKit(
	manifest: ProjectManifest,
	context: AiContext,
	options: AiOptions,
): AiPlan {
	if (options.level === "none") {
		return { files: [], scripts: {}, ai: { level: "none", agents: [], skills: [], prompts: [] } };
	}
	const { units, kit, versions } = context;
	const agents = allAgents.filter((agent) => options.agents.includes(agent));
	const skills = selectSkills(manifest, context, options);
	const files: PlannedFile[] = skills.flatMap((name) => skillFiles(kit, name));

	const instructions: { file: string; source: string; values: Record<string, string> }[] = [
		{ file: "typescript.instructions.md", source: "typescript", values: {} },
		{ file: "commits.instructions.md", source: "commits", values: {} },
		...manifest.apps.map((app) => ({
			file: `app-${app.name}.instructions.md`,
			source: app.template,
			values: { appName: app.name, applyTo: app.path === "." ? "**" : `${app.path}/**` },
		})),
	];
	const instructionLines: string[] = [];
	for (const { file, source, values } of instructions) {
		const template = join(kit.dir, "instructions", `${source}.instructions.md.tmpl`);
		const text = readFileSync(template, "utf8");
		files.push({ path: `.github/instructions/${file}`, content: render(text, values, template) });
		const description = /^description: "(.*)"$/m.exec(text)?.[1] ?? "";
		instructionLines.push(
			`- \`.github/instructions/${file}\` — ${render(description, values, template)}`,
		);
	}

	const values = {
		name: manifest.name,
		nodeVersion: versions.runtime.node,
		pnpmVersion: versions.runtime.pnpm,
		projectSummary: projectSummary(manifest, units),
		appsTable: appsTable(manifest, units),
		instructionsList: instructionLines.join("\n"),
		governanceSection:
			options.level === "full"
				? readFileSync(join(kit.dir, "governance", "full", "agents-section.md"), "utf8").trimEnd()
				: "",
	};
	const adapters: Readonly<Record<string, Agent>> = {
		"CLAUDE.md": "claude-code",
		".github/copilot-instructions.md": "copilot",
	};
	const levels = options.level === "full" ? ["standard", "full"] : ["standard"];
	for (const dir of levels.map((level) => join(kit.dir, "governance", level, "files"))) {
		for (const file of listFiles(dir)) {
			const output = outputPath(file);
			const agent = adapters[output.path];
			if (agent !== undefined && !agents.includes(agent)) {
				continue;
			}
			const raw = readFileSync(join(dir, file), "utf8");
			const content = output.template
				? render(raw, values, join(dir, file)).replace(/\n+$/, "\n")
				: raw;
			files.push({ path: output.path, content });
		}
	}

	const pr = kit.prompts.get("pr");
	if (pr !== undefined) {
		files.push({ path: ".github/pull_request_template.md", content: `${pr.template.trim()}\n` });
	}
	const prompts = agents.some((agent) => agent !== "codex") ? [...kit.prompts.keys()].sort() : [];
	if (agents.includes("claude-code")) {
		files.push({ path: ".claude/skills", target: "../.agents/skills" });
		for (const id of prompts) {
			const prompt = kit.prompts.get(id);
			if (prompt !== undefined) {
				files.push({ path: `.claude/commands/${id}.md`, content: claudeCommand(prompt) });
			}
		}
	}
	if (agents.includes("copilot")) {
		for (const id of prompts) {
			const prompt = kit.prompts.get(id);
			if (prompt !== undefined) {
				files.push({ path: `.github/prompts/${id}.prompt.md`, content: copilotPrompt(prompt) });
			}
		}
	}

	return {
		files: files.sort((left, right) => (left.path < right.path ? -1 : 1)),
		scripts: options.level === "full" ? changesCheckScript : {},
		ai: { level: options.level, agents, skills, prompts },
	};
}
