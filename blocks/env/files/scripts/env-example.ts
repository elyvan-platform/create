import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { envSchema } from "../src/env/index.ts";

// Writes .env.example from the environment schema; with --check, fails when the file is stale.

const header =
	"# Generated from the environment schema in src/env. Run `pnpm env:example` after changing it.";

function entry(name: string, schema: z.ZodType): string {
	const meta = z.globalRegistry.get(schema);
	const examples: unknown = meta?.examples;
	const example: unknown = Array.isArray(examples) ? examples[0] : undefined;
	const exampleText = example === undefined ? "" : String(example);
	const lines = meta?.description === undefined ? [] : [`# ${meta.description}`];
	const unset = schema.safeParse(undefined);
	if (!unset.success) {
		lines.push(`${name}=${exampleText}`);
	} else if (unset.data === undefined) {
		lines.push(`# ${name}=${exampleText}`);
	} else {
		lines.push(`${name}=${String(unset.data)}`);
	}
	return lines.join("\n");
}

const entries = Object.entries<z.ZodType>(envSchema.shape).map(([name, schema]) =>
	entry(name, schema),
);
const expected = `${[header, ...entries].join("\n\n")}\n`;
const target = new URL("../.env.example", import.meta.url);

if (process.argv.includes("--check")) {
	const current = existsSync(target) ? readFileSync(target, "utf8") : null;
	if (current !== expected) {
		console.error(".env.example does not match the environment schema. Run `pnpm env:example`.");
		process.exitCode = 1;
	}
} else {
	writeFileSync(target, expected);
	console.log("Wrote .env.example");
}
