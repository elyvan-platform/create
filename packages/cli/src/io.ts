import { type Prompter, readlinePrompter } from "./prompts.js";

export type Io = {
	readonly stdout: (text: string) => void;
	readonly stderr: (text: string) => void;
	readonly cwd: string;
	/** Asks the user questions; `null` when there is no terminal to ask in. */
	readonly prompter: Prompter | null;
};

export function processIo(): Io {
	return {
		stdout: (text) => process.stdout.write(text),
		stderr: (text) => process.stderr.write(text),
		cwd: process.cwd(),
		prompter: process.stdin.isTTY ? readlinePrompter(process.stdin, process.stderr) : null,
	};
}
