import type { Command } from "../command.js";
import { CliError } from "../errors.js";

export const createCommand: Command = {
	name: "create",
	summary: "Create a new project",
	usage: "elyvan create [name] [options]",
	run: async () => {
		throw new CliError("Project generation is not available in this version yet.", {
			hint: "Run `elyvan list` to see what this version ships.",
		});
	},
};
