import { resolve } from "node:path";
import { assetsRoot } from "../assets.js";
import type { CommandValues } from "../command.js";
import { type Kit, loadKit } from "../engine/kit.js";
import type { VersionMatrix } from "../engine/schema.js";
import { loadUnits, loadVersionMatrix, type Units } from "../engine/units.js";
import { CliError } from "../errors.js";
import type { Io } from "../io.js";

export type Catalogue = {
	readonly units: Units;
	readonly versions: VersionMatrix;
	readonly kit: Kit;
};

export function loadCatalogue(root: string = assetsRoot()): Catalogue {
	const units = loadUnits(root);
	return { units, versions: loadVersionMatrix(root), kit: loadKit(root, units) };
}

/** The project directory: `--dir`, or the current directory. */
export function projectDir(io: Io, values: CommandValues): string {
	const dir = values.dir;
	return resolve(io.cwd, typeof dir === "string" ? dir : ".");
}

export function stringList(value: CommandValues[string]): string[] {
	if (value === undefined) {
		return [];
	}
	return (Array.isArray(value) ? value : [value]).filter(
		(item): item is string => typeof item === "string",
	);
}

/** Asks before changing existing files; without a terminal, `--yes` is required. */
export async function confirmChange(
	io: Io,
	values: CommandValues,
	question: string,
): Promise<void> {
	if (values.yes === true) {
		return;
	}
	if (io.prompter === null) {
		throw new CliError(`${question} Nothing was changed.`, { hint: "Pass --yes to confirm." });
	}
	try {
		if (!(await io.prompter.confirm(question, false))) {
			throw new CliError("Cancelled; nothing was changed.");
		}
	} finally {
		io.prompter.close();
	}
}
