import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { type Command, writeJson } from "../command.js";
import { renderDocument } from "../engine/ai.js";
import { CliError } from "../errors.js";
import { loadCatalogue, projectDir } from "./shared.js";

const usage = "elyvan new <type> <title...> [--dir <path>] [--dry-run]";

function slugify(title: string): string {
	return title
		.normalize("NFKD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 60)
		.replace(/-+$/, "");
}

/** Next four-digit number in the folder of `pattern` (for ADRs). */
function nextNumber(dir: string, pattern: string): string {
	const folder = join(dir, posix.dirname(pattern));
	const numbers = existsSync(folder)
		? readdirSync(folder).map((name) => Number(/^(\d{4})-/.exec(name)?.[1] ?? 0))
		: [];
	return String(Math.max(0, ...numbers) + 1).padStart(4, "0");
}

export const newCommand: Command = {
	name: "new",
	summary: "Create a document from a template (spec, plan, framing, adr, pr, readiness)",
	usage,
	options: {
		dir: { type: "string" },
		"dry-run": { type: "boolean" },
	},
	run: async ({ io, json, args, values }) => {
		const { kit } = loadCatalogue();
		const [type, ...words] = args;
		const prompt = type === undefined ? undefined : kit.prompts.get(type);
		if (prompt === undefined) {
			throw new CliError(
				type === undefined ? "Name a document type." : `Unknown document type: ${type}.`,
				{
					hint: `Types: ${[...kit.prompts.keys()].join(", ")}. Usage: ${usage}`,
				},
			);
		}
		const title = words.join(" ").trim();
		const slug = slugify(title);
		if (slug === "") {
			throw new CliError("A title is required.", { hint: `Usage: ${usage}` });
		}
		const dir = projectDir(io, values);
		const date = new Date().toISOString().slice(0, 10);
		const document = renderDocument(prompt, {
			title,
			date,
			slug,
			number: nextNumber(dir, prompt.output),
		});
		if (document.path === null) {
			if (json) {
				writeJson(io, { type: prompt.id, path: null, content: document.content });
			} else {
				io.stdout(document.content);
			}
			return;
		}
		const target = join(dir, document.path);
		if (existsSync(target)) {
			throw new CliError(`${document.path} already exists.`, { hint: "Choose another title." });
		}
		if (values["dry-run"] !== true) {
			mkdirSync(dirname(target), { recursive: true });
			writeFileSync(target, document.content, { flag: "wx" });
		}
		if (json) {
			writeJson(io, { type: prompt.id, path: document.path, dryRun: values["dry-run"] === true });
		} else {
			io.stdout(`${values["dry-run"] === true ? "Would create" : "Created"} ${document.path}\n`);
		}
	},
};
