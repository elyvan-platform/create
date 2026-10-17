import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { type Command, writeJson } from "../command.js";
import { CliError } from "../errors.js";
import { cliVersion } from "../version.js";

export type Info = {
	readonly cli: string;
	readonly node: string;
	readonly pnpm: string | null;
	readonly platform: string;
	readonly arch: string;
	readonly manifest: string | null;
};

function pnpmVersion(): string | null {
	const result = spawnSync("pnpm", ["--version"], { encoding: "utf8", shell: false });
	if (result.error !== undefined || result.status !== 0) {
		return null;
	}
	return result.stdout.trim();
}

export function collectInfo(cwd: string): Info {
	const manifestPath = join(cwd, "elyvan.json");
	return {
		cli: cliVersion(),
		node: process.versions.node,
		pnpm: pnpmVersion(),
		platform: process.platform,
		arch: process.arch,
		manifest: existsSync(manifestPath) ? manifestPath : null,
	};
}

export const infoCommand: Command = {
	name: "info",
	summary: "Show CLI, runtime and project information",
	usage: "elyvan info [--json]",
	run: async ({ io, json, args }) => {
		if (args.length > 0) {
			throw new CliError(`Unexpected argument: ${args[0]}`, {
				hint: "Usage: elyvan info [--json]",
			});
		}
		const info = collectInfo(io.cwd);
		if (json) {
			writeJson(io, info);
			return;
		}
		io.stdout(
			[
				`elyvan   ${info.cli}`,
				`node     ${info.node}`,
				`pnpm     ${info.pnpm ?? "not found"}`,
				`platform ${info.platform} (${info.arch})`,
				`project  ${info.manifest ?? "no elyvan.json in the current directory"}`,
				"",
			].join("\n"),
		);
	},
};
