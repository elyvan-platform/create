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
	readonly run: (context: CommandContext) => Promise<void>;
};

export function writeJson(io: Io, value: unknown): void {
	io.stdout(`${JSON.stringify(value, null, 2)}\n`);
}
