import { type ParseArgsOptionsConfig, parseArgs } from "node:util";
import { type Command, writeJson } from "./command.js";
import { addCommand } from "./commands/add.js";
import { aiCommand } from "./commands/ai.js";
import { createCommand } from "./commands/create.js";
import { doctorCommand } from "./commands/doctor.js";
import { infoCommand } from "./commands/info.js";
import { initCommand } from "./commands/init.js";
import { listCommand } from "./commands/list.js";
import { newCommand } from "./commands/new.js";
import { skillsCommand } from "./commands/skills.js";
import { syncCommand } from "./commands/sync.js";
import { CliError } from "./errors.js";
import { type Io, processIo } from "./io.js";
import { cliVersion } from "./version.js";

export const commands: readonly Command[] = [
	createCommand,
	initCommand,
	addCommand,
	syncCommand,
	aiCommand,
	skillsCommand,
	newCommand,
	doctorCommand,
	infoCommand,
	listCommand,
];

const globalOptions = {
	help: { type: "boolean", short: "h" },
	version: { type: "boolean", short: "v" },
	json: { type: "boolean" },
	verbose: { type: "boolean" },
} as const;

function mainHelp(): string {
	const width = Math.max(...commands.map((command) => command.name.length));
	return [
		"Usage: elyvan <command> [options]",
		"",
		"Commands:",
		...commands.map((command) => `  ${command.name.padEnd(width)}  ${command.summary}`),
		"",
		"Options:",
		"  -h, --help     Show help (also after a command)",
		"  -v, --version  Show the CLI version",
		"  --json         Machine-readable output on stdout",
		"  --verbose      Show detailed diagnostics on failure",
		"",
	].join("\n");
}

function commandHelp(command: Command): string {
	const help = command.help === undefined ? "" : `\n${command.help}`;
	return `Usage: ${command.usage}\n\n${command.summary}.\n${help}`;
}

function parse(argv: readonly string[], commandOptions: ParseArgsOptionsConfig = {}) {
	try {
		return parseArgs({
			args: [...argv],
			options: { ...commandOptions, ...globalOptions },
			allowPositionals: true,
			allowNegative: true,
			strict: true,
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		throw new CliError(message, { hint: "Run `elyvan --help` to see the available options." });
	}
}

function firstPositional(argv: readonly string[]): string | undefined {
	return argv.find((arg) => !arg.startsWith("-"));
}

/** Runs the CLI and returns the process exit code. Never throws. */
export async function run(argv: readonly string[], io: Io = processIo()): Promise<number> {
	const json = argv.includes("--json");
	const verbose = argv.includes("--verbose");
	try {
		// Global options are all boolean, so the first non-option argument is the command.
		const requested = commands.find((candidate) => candidate.name === firstPositional(argv));
		const { values, positionals } = parse(argv, requested?.options);
		const [name, ...args] = positionals;
		if (values.version === true && name === undefined) {
			if (json) {
				writeJson(io, { version: cliVersion() });
			} else {
				io.stdout(`${cliVersion()}\n`);
			}
			return 0;
		}
		if (name === undefined) {
			io.stdout(mainHelp());
			return values.help === true ? 0 : 1;
		}
		const command = commands.find((candidate) => candidate.name === name);
		if (command === undefined) {
			throw new CliError(`Unknown command: ${name}`, {
				hint: "Run `elyvan --help` to see the available commands.",
			});
		}
		if (values.help === true) {
			io.stdout(commandHelp(command));
			return 0;
		}
		const {
			help: _help,
			version: _version,
			json: _json,
			verbose: _verbose,
			...commandValues
		} = values;
		return (
			(await command.run({ io, json: values.json === true, args, values: commandValues })) ?? 0
		);
	} catch (error) {
		return reportError(io, error, { json, verbose });
	}
}

function reportError(io: Io, error: unknown, options: { json: boolean; verbose: boolean }): number {
	const expected = error instanceof CliError;
	const message = error instanceof Error ? error.message : String(error);
	const hint = expected
		? error.hint
		: "This is a bug in elyvan. Re-run with --verbose and report it.";
	if (options.json) {
		writeJson(io, { error: { message, hint: hint ?? null } });
	}
	io.stderr(`error: ${message}\n`);
	if (hint !== undefined) {
		io.stderr(`hint: ${hint}\n`);
	}
	if (options.verbose && error instanceof Error && error.stack !== undefined) {
		io.stderr(`${error.stack}\n`);
	}
	return expected ? error.exitCode : 1;
}
