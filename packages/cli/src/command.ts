import type { Io } from "./io.js";

export type CommandContext = {
	readonly io: Io;
	readonly json: boolean;
	readonly args: readonly string[];
};

export type Command = {
	readonly name: string;
	readonly summary: string;
	readonly usage: string;
	readonly run: (context: CommandContext) => Promise<void>;
};

export function writeJson(io: Io, value: unknown): void {
	io.stdout(`${JSON.stringify(value, null, 2)}\n`);
}
