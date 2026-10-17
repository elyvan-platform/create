import { readFileSync } from "node:fs";

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

/** Version of this CLI, read from its own package.json (works from `src/` and `dist/`). */
export function cliVersion(): string {
	const manifest: unknown = JSON.parse(
		readFileSync(new URL("../package.json", import.meta.url), "utf8"),
	);
	if (!isRecord(manifest) || typeof manifest.version !== "string") {
		throw new Error("The CLI package.json has no version field.");
	}
	return manifest.version;
}
