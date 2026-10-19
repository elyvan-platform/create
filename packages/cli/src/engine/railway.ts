import { formatTsValue, TsExpression } from "./format.js";
import type { ProjectManifest } from "./schema.js";
import { generatedHeader } from "./services.js";

// `.railway/services.ts` (ADR 0013): one Railway service per app with a Dockerfile, plus the
// databases those apps use. Engine-owned; `.railway/railway.ts` (user-owned) composes it.

export const railwayServicesPath = ".railway/services.ts";

function tsHeader(): string {
	return generatedHeader.replace(/^#/, "//");
}

export function renderRailwayServices(
	manifest: ProjectManifest,
	dockerApps: readonly string[],
	databaseApps: readonly string[],
): string {
	const apps = manifest.apps.filter((app) => dockerApps.includes(app.name));
	const usesDatabase = apps.some((app) => databaseApps.includes(app.name));
	const services = apps.map((app) => {
		const dockerfile = app.path === "." ? "Dockerfile" : `${app.path}/Dockerfile`;
		const config: Record<string, unknown> = {
			source: new TsExpression("source"),
			build: {
				builder: "DOCKERFILE",
				dockerfilePath: dockerfile,
				watchPatterns: app.path === "." ? undefined : [`${app.path}/**`, "packages/**"],
			},
			healthcheck: "/ready",
			env: databaseApps.includes(app.name)
				? { DATABASE_URL: new TsExpression("db.env.DATABASE_URL") }
				: undefined,
		};
		return `\t\tservice(${JSON.stringify(app.name)}, ${formatTsValue(config, 2, 0)}),`;
	});
	const imports = usesDatabase
		? "postgres, type SourceConfig, service"
		: "type SourceConfig, service";
	return [
		tsHeader(),
		`import { ${imports} } from "railway/iac";`,
		"",
		"/** One service per app, built from its Dockerfile, and the databases the apps use. */",
		"export function resources(source: SourceConfig) {",
		...(usesDatabase ? ['\tconst db = postgres("db");'] : []),
		"\treturn [",
		...(usesDatabase ? ["\t\tdb,"] : []),
		...services,
		"\t];",
		"}",
		"",
	].join("\n");
}
