import { readFileSync } from "node:fs";

export type AppVersion = {
	readonly name: string;
	readonly version: string;
};

function readVersion(): AppVersion {
	// `../package.json` is the app manifest from both `src/` and `dist/`.
	const manifest: unknown = JSON.parse(
		readFileSync(new URL("../package.json", import.meta.url), "utf8"),
	);
	if (
		typeof manifest !== "object" ||
		manifest === null ||
		!("name" in manifest) ||
		!("version" in manifest) ||
		typeof manifest.name !== "string" ||
		typeof manifest.version !== "string"
	) {
		throw new Error("package.json needs string `name` and `version` fields.");
	}
	return { name: manifest.name, version: manifest.version };
}

export const appVersion: AppVersion = readVersion();
