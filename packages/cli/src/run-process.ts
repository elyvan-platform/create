import { spawnSync } from "node:child_process";
import { CliError } from "./errors.js";

/**
 * Runs a command to completion with its output on stderr (stdout stays reserved for the
 * command's own result). Throws a `CliError` when it cannot start or exits non-zero.
 */
export function runProcess(
	command: string,
	args: readonly string[],
	cwd: string,
	hint: string,
): void {
	const result = spawnSync(command, args, { cwd, stdio: ["ignore", 2, 2], shell: false });
	if (result.error !== undefined) {
		throw new CliError(`Could not run ${command}: ${result.error.message}`, { hint });
	}
	if (result.status !== 0) {
		const status =
			result.status === null ? `signal ${result.signal}` : `exit code ${result.status}`;
		throw new CliError(`${[command, ...args].join(" ")} failed (${status}).`, { hint });
	}
}
