import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { EngineError } from "./errors.js";
import { kitManifestSchema } from "./schema.js";
import type { Units } from "./units.js";

// The AI kit catalogue (ADR 0010): skills in the Agent Skills format, prompts that produce both
// document templates and agent commands, per-area instruction templates and governance files.

export type KitSkill = {
	readonly name: string;
	readonly tier: "stack" | "process";
	readonly description: string;
	readonly dir: string;
};

export type Prompt = {
	readonly id: string;
	readonly title: string;
	readonly description: string;
	readonly argument: string;
	/** Path pattern with `{{slug}}`, `{{date}}`, `{{number}}`, or `stdout`. */
	readonly output: string;
	readonly instructions: string;
	readonly template: string;
};

export type Kit = {
	readonly dir: string;
	readonly skills: ReadonlyMap<string, KitSkill>;
	readonly prompts: ReadonlyMap<string, Prompt>;
};

const templateMarker = "<!-- template -->";

/** Splits `---` frontmatter of `key: value` lines (values may be JSON-quoted) from the body. */
export function parseFrontmatter(
	text: string,
	file: string,
): { readonly fields: ReadonlyMap<string, string>; readonly body: string } {
	const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
	if (match === null || match[1] === undefined) {
		throw new EngineError(`${file} has no frontmatter.`);
	}
	const fields = new Map<string, string>();
	for (const line of match[1].split("\n")) {
		const field = /^([a-z][a-z-]*):\s*(.*)$/.exec(line);
		if (field === null || field[1] === undefined || field[2] === undefined) {
			throw new EngineError(`${file}: invalid frontmatter line "${line}".`);
		}
		const raw = field[2].trim();
		const value: unknown = raw.startsWith('"') ? JSON.parse(raw) : raw;
		if (typeof value !== "string") {
			throw new EngineError(`${file}: frontmatter value of ${field[1]} must be a string.`);
		}
		fields.set(field[1], value);
	}
	return { fields, body: text.slice(match[0].length) };
}

function required(fields: ReadonlyMap<string, string>, key: string, file: string): string {
	const value = fields.get(key);
	if (value === undefined || value === "") {
		throw new EngineError(`${file}: frontmatter needs "${key}".`);
	}
	return value;
}

function loadPrompt(file: string, id: string): Prompt {
	const { fields, body } = parseFrontmatter(readFileSync(file, "utf8"), file);
	const parts = body.split(`${templateMarker}\n`);
	if (parts.length !== 2 || parts[0] === undefined || parts[1] === undefined) {
		throw new EngineError(`${file} needs exactly one "${templateMarker}" line.`);
	}
	if (required(fields, "id", file) !== id) {
		throw new EngineError(`${file}: id must equal the file name.`);
	}
	return {
		id,
		title: required(fields, "title", file),
		description: required(fields, "description", file),
		argument: required(fields, "argument", file),
		output: required(fields, "output", file),
		instructions: parts[0].trim(),
		template: parts[1],
	};
}

/** Loads `ai-kit/` under `root` and checks it against the units' `skills`. */
export function loadKit(root: string, units: Units): Kit {
	const dir = join(root, "ai-kit");
	const manifestFile = join(dir, "kit.json");
	const parsed = kitManifestSchema.safeParse(JSON.parse(readFileSync(manifestFile, "utf8")));
	if (!parsed.success) {
		throw new EngineError(`Invalid ${manifestFile}: ${parsed.error.message}`);
	}
	const skills = new Map<string, KitSkill>();
	const folders = readdirSync(join(dir, "skills")).sort();
	for (const name of folders) {
		const tier = parsed.data.skills[name];
		if (tier === undefined) {
			throw new EngineError(`ai-kit/skills/${name} is not listed in ai-kit/kit.json.`);
		}
		const file = join(dir, "skills", name, "SKILL.md");
		const { fields } = parseFrontmatter(readFileSync(file, "utf8"), file);
		if (required(fields, "name", file) !== name) {
			throw new EngineError(`${file}: name must equal the folder name.`);
		}
		skills.set(name, {
			name,
			tier,
			description: required(fields, "description", file),
			dir: join(dir, "skills", name),
		});
	}
	for (const name of Object.keys(parsed.data.skills)) {
		if (!skills.has(name)) {
			throw new EngineError(`ai-kit/kit.json lists ${name}, which has no folder.`);
		}
	}

	const used = new Set<string>();
	for (const unit of [
		units.base,
		...units.shapes.values(),
		...units.apps.values(),
		...units.blocks.values(),
	]) {
		for (const name of unit.skills) {
			const skill = skills.get(name);
			if (skill === undefined || skill.tier !== "stack") {
				throw new EngineError(
					`${unit.id} lists skill "${name}", which is not a stack skill in ai-kit.`,
				);
			}
			used.add(name);
		}
	}
	for (const skill of skills.values()) {
		if (skill.tier === "stack" && !used.has(skill.name)) {
			throw new EngineError(`Stack skill ${skill.name} is not used by any template or block.`);
		}
	}

	const prompts = new Map<string, Prompt>();
	for (const file of readdirSync(join(dir, "prompts"))
		.filter((name) => name.endsWith(".md"))
		.sort()) {
		const id = file.slice(0, -".md".length);
		prompts.set(id, loadPrompt(join(dir, "prompts", file), id));
	}
	if (!existsSync(join(dir, "governance", "standard"))) {
		throw new EngineError("ai-kit/governance/standard is missing.");
	}
	return { dir, skills, prompts };
}
