import { EngineError } from "./errors.js";
import type { VersionMatrix } from "./schema.js";
import { generatedHeader } from "./services.js";

// `docker-compose.prod.yml` (ADR 0023): self-hosting with the same Dockerfiles Railway uses. One
// service per app with a Dockerfile, a one-shot `<app>-migrate` before each app that uses the
// database, and PostgreSQL on a named volume when any of them does. Engine-owned.

export const productionComposePath = "docker-compose.prod.yml";

export type ProductionApp = {
	readonly name: string;
	readonly path: string;
	readonly database: boolean;
};

/** `api` → `API_PORT`: the host port variable of an app. */
function portVariable(app: string): string {
	return `${app.toUpperCase().replaceAll("-", "_")}_PORT`;
}

function quote(value: string): string {
	return JSON.stringify(value);
}

/** `docker-compose.prod.yml`, or `null` when no app has a Dockerfile. */
export function renderProductionCompose(
	project: string,
	apps: readonly ProductionApp[],
	versions: VersionMatrix,
): string | null {
	if (apps.length === 0) {
		return null;
	}
	const usesDatabase = apps.some((app) => app.database);
	const postgresTag = versions.images.postgres;
	if (usesDatabase && postgresTag === undefined) {
		throw new EngineError("The postgres image has no tag in versions/matrix.json.");
	}
	// biome-ignore lint/suspicious/noTemplateCurlyInString: Compose interpolation, not a template.
	const databaseUrl = "postgres://postgres:${POSTGRES_PASSWORD}@postgres:5432/postgres";
	const lines = [
		generatedHeader,
		"#",
		"# Self-hosting: every app built from its Dockerfile, with its settings in <app>/.env.production",
		"# (start from .env.example; never commit it).",
		...(usesDatabase
			? [
					"# PostgreSQL keeps its data in the postgres-data volume; set POSTGRES_PASSWORD in the .env",
					"# next to this file. DATABASE_URL is set here, and migrations run before each app starts.",
				]
			: []),
		...(apps.length > 1
			? ["# Apps reach each other by service name, e.g. API_URL=http://api:3000 for a web app."]
			: []),
		"#",
		"#   docker compose -f docker-compose.prod.yml up -d --build --wait",
		"",
		// Apart from the development services, which take the folder name.
		`name: ${project}-prod`,
		"",
		"services:",
	];
	if (usesDatabase) {
		lines.push(
			"  postgres:",
			`    image: postgres:${postgresTag}`,
			"    environment:",
			// biome-ignore lint/suspicious/noTemplateCurlyInString: Compose interpolation, not a template.
			'      POSTGRES_PASSWORD: "${POSTGRES_PASSWORD:?Set POSTGRES_PASSWORD in .env}"',
			"    volumes:",
			"      - postgres-data:/var/lib/postgresql",
			"    healthcheck:",
			'      test: ["CMD-SHELL", "pg_isready -U postgres"]',
			"      interval: 5s",
			"      timeout: 5s",
			"      retries: 10",
			"    restart: unless-stopped",
		);
	}
	apps.forEach((app, index) => {
		const dockerfile = app.path === "." ? "Dockerfile" : `${app.path}/Dockerfile`;
		const envFile = app.path === "." ? ".env.production" : `${app.path}/.env.production`;
		const build = [
			"    build:",
			"      context: .",
			`      dockerfile: ${dockerfile}`,
			`    image: ${project}-${app.name}`,
			"    env_file:",
			`      - ${envFile}`,
		];
		const database = app.database
			? ["    environment:", `      DATABASE_URL: ${quote(databaseUrl)}`]
			: [];
		if (app.database) {
			lines.push(
				`  ${app.name}-migrate:`,
				...build,
				...database,
				'    command: ["pnpm", "db:migrate"]',
				"    depends_on:",
				"      postgres:",
				"        condition: service_healthy",
				'    restart: "no"',
			);
		}
		lines.push(
			`  ${app.name}:`,
			...build,
			...database,
			"    ports:",
			`      - ${quote(`\${${portVariable(app.name)}:-${3000 + index}}:3000`)}`,
			"    healthcheck:",
			"      test:",
			"        - CMD",
			"        - node",
			"        - -e",
			`        - ${quote("fetch('http://127.0.0.1:3000/ready').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))")}`,
			"      interval: 10s",
			"      timeout: 5s",
			"      retries: 6",
			"      start_period: 20s",
			...(app.database
				? [
						"    depends_on:",
						`      ${app.name}-migrate:`,
						"        condition: service_completed_successfully",
					]
				: []),
			"    restart: unless-stopped",
		);
	});
	if (usesDatabase) {
		lines.push("", "volumes:", "  postgres-data:");
	}
	return `${lines.join("\n")}\n`;
}
