import type { ParseArgsOptionsConfig } from "node:util";
import type { Io } from "./io.js";

export type CommandValues = Readonly<
	Record<string, string | boolean | readonly (string | boolean)[] | undefined>
>;

export type CommandContext = {
	readonly io: Io;
	readonly json: boolean;
	readonly args: readonly string[];
	/** Values of the command's own options (global options excluded). */
	readonly values: CommandValues;
};

export type Command = {
	readonly name: string;
	readonly summary: string;
	readonly usage: string;
	/** Options parsed in addition to the global ones. */
	readonly options?: ParseArgsOptionsConfig;
	/** Extra help text printed after the usage line and summary. */
	readonly help?: string;
	/** Resolves to the exit code when it is not 0 without being an error (e.g. a failed check). */
	readonly run: (context: CommandContext) => Promise<number | undefined>;
};

export function writeJson(io: Io, value: unknown): void {
	io.stdout(`${JSON.stringify(value, null, 2)}\n`);
}
