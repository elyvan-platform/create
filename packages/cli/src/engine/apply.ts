import { existsSync, mkdirSync, readdirSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CliError } from "../errors.js";
import type { PlannedFile } from "./plan.js";

/** A new project goes into a missing or empty directory only. */
export function ensureEmptyDirectory(dir: string): void {
	if (!existsSync(dir)) {
		return;
	}
	if (!statSync(dir).isDirectory()) {
		throw new CliError(`${dir} exists and is not a directory.`, {
			hint: "Choose another project name or pass --dir.",
		});
	}
	if (readdirSync(dir).length > 0) {
		throw new CliError(`${dir} is not empty.`, {
			hint: "Choose another project name, pass --dir, or empty the directory.",
		});
	}
}

/**
 * Writes every planned file and link. Files are created exclusively (`wx`) and links fail on an
 * existing path, so nothing is overwritten; on failure the error states how many were written.
 */
export function writeFiles(dir: string, files: readonly PlannedFile[]): void {
	let written = 0;
	for (const file of files) {
		const path = join(dir, file.path);
		try {
			mkdirSync(dirname(path), { recursive: true });
			if ("target" in file) {
				symlinkSync(file.target, path, "dir");
			} else {
				writeFileSync(path, file.content, { flag: "wx" });
			}
		} catch (error) {
			const reason = error instanceof Error ? error.message : String(error);
			throw new CliError(`Could not write ${file.path}: ${reason}`, {
				hint: `${written} of ${files.length} files were written to ${dir}; remove it before retrying.`,
			});
		}
		written += 1;
	}
}
