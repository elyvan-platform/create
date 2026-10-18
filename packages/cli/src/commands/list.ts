import { type CatalogEntry, loadCatalog } from "../catalog.js";
import { type Command, writeJson } from "../command.js";
import { CliError } from "../errors.js";

const sections = ["templates", "blocks"] as const;
type Section = (typeof sections)[number];

function isSection(value: string): value is Section {
	return sections.some((section) => section === value);
}

function formatSection(title: string, entries: readonly CatalogEntry[]): string {
	if (entries.length === 0) {
		return `${title}\n  (none available in this version)\n`;
	}
	const width = Math.max(...entries.map((entry) => entry.id.length));
	const lines = entries.map((entry) => `  ${entry.id.padEnd(width)}  ${entry.description}`);
	return `${title}\n${lines.join("\n")}\n`;
}

export const listCommand: Command = {
	name: "list",
	summary: "List available templates and blocks",
	usage: "elyvan list [templates|blocks] [--json]",
	run: async ({ io, json, args }) => {
		const [filter, ...rest] = args;
		if (rest.length > 0 || (filter !== undefined && !isSection(filter))) {
			throw new CliError(`Unexpected argument: ${rest[0] ?? filter}`, {
				hint: "Usage: elyvan list [templates|blocks] [--json]",
			});
		}
		const catalog = loadCatalog();
		const selected = filter === undefined ? sections : [filter];
		if (json) {
			writeJson(io, Object.fromEntries(selected.map((section) => [section, catalog[section]])));
			return;
		}
		io.stdout(
			selected
				.map((section) =>
					formatSection(section === "templates" ? "Templates" : "Blocks", catalog[section]),
				)
				.join("\n"),
		);
	},
};
