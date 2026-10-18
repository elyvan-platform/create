import { existsSync, readdirSync } from "node:fs";
import { join, posix, relative, sep } from "node:path";
import { EngineError } from "./errors.js";

export type Placeholders = Readonly<Record<string, string>>;

const placeholder = /\{\{\s*([A-Za-z][A-Za-z0-9]*)\s*\}\}/g;

/** Replaces `{{name}}` placeholders; an unknown placeholder is an error, never left in place. */
export function render(source: string, values: Placeholders, file: string): string {
	return source.replace(placeholder, (_match, name: string) => {
		const value = values[name];
		if (value === undefined) {
			throw new EngineError(`Unknown placeholder {{${name}}} in ${file}.`);
		}
		return value;
	});
}

/** Relative POSIX paths of every file under `dir`, sorted; empty when `dir` does not exist. */
export function listFiles(dir: string): string[] {
	if (!existsSync(dir)) {
		return [];
	}
	return readdirSync(dir, { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile())
		.map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join(posix.sep))
		.sort();
}

/**
 * Where a unit file lands: `.tmpl` files are rendered and lose the suffix; `_gitignore` becomes
 * `.gitignore` (npm strips `.gitignore` from published packages).
 */
export function outputPath(file: string): { readonly path: string; readonly template: boolean } {
	const template = file.endsWith(".tmpl");
	const path = template ? file.slice(0, -".tmpl".length) : file;
	const name = posix.basename(path);
	return {
		path: name === "_gitignore" ? posix.join(posix.dirname(path), ".gitignore") : path,
		template,
	};
}
