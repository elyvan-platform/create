/** One generated project: the `elyvan create` flags after the name, and whether CI runs it on every push. */
export type Variant = {
	readonly id: string;
	readonly args: readonly string[];
	readonly pr: boolean;
	/** Extra `pnpm` scripts run after `build`. */
	readonly scripts?: readonly string[];
	/** Commands run in the project after `build`, before `scripts`. */
	readonly commands?: readonly (readonly string[])[];
	/** `elyvan add` invocations (arguments after `add`) run after `create`, with their own install. */
	readonly add?: readonly (readonly string[])[];
	/** Run `elyvan init` (`args` are its flags) in an existing, empty git repository instead of `create`. */
	readonly init?: boolean;
	/** Starts `docker-compose.prod.yml` and checks every app's `/ready` (otherwise only validated). */
	readonly production?: boolean;
};

// The PR subset covers every template and both shapes; the rest runs nightly, on versions/
// changes and on demand (ADR 0005).
// After `build`: the Tailwind stylesheet reached the production bundle (theme variables are always emitted).
const tailwindInBundle = [
	"node",
	"--input-type=module",
	"-e",
	`import { globSync, readFileSync } from "node:fs"; const css = globSync("**/.next/static/**/*.css", { exclude: (name) => name === "node_modules" }); if (!css.some((file) => readFileSync(file, "utf8").includes("--primary-foreground"))) { console.error("Tailwind CSS is missing from the Next.js bundle"); process.exit(1); }`,
] as const;

// The Button's utility classes live in packages/ui: they only appear when `@source` points at it.
const tailwindUiInBundle = [
	"node",
	"--input-type=module",
	"-e",
	`import { globSync, readFileSync } from "node:fs"; const css = globSync("**/.next/static/**/*.css", { exclude: (name) => name === "node_modules" }); if (!css.some((file) => /\\.bg-primary\\b/.test(readFileSync(file, "utf8")))) { console.error("The ui package classes are missing from the Next.js bundle"); process.exit(1); }`,
] as const;

export const variants: readonly Variant[] = [
	{ id: "fastify-single", args: ["--template", "fastify", "--with", "vitest"], pr: true },
	{
		id: "nextjs-single",
		args: ["--template", "nextjs", "--with", "vitest", "--with", "playwright"],
		commands: [["pnpm", "exec", "playwright", "install", "chromium"]],
		scripts: ["e2e"],
		pr: true,
	},
	{ id: "astro-single", args: ["--template", "astro", "--with", "vitest"], pr: true },
	{
		id: "astro-cloudflare",
		args: ["--template", "astro", "--with", "cloudflare", "--with", "vitest", "--with", "ci"],
		pr: true,
	},
	{ id: "nextjs-cloudflare", args: ["--template", "nextjs", "--with", "cloudflare"], pr: true },
	{
		id: "add-cloudflare-to-monorepo",
		args: [
			"--shape",
			"monorepo",
			"--app",
			"api:fastify",
			"--app",
			"web:nextjs",
			"--app",
			"site:astro",
		],
		add: [["cloudflare"]],
		pr: true,
	},
	{ id: "expo-single", args: ["--template", "expo"], pr: true },
	{
		id: "monorepo-all",
		args: [
			"--app",
			"api:fastify",
			"--app",
			"web:nextjs",
			"--app",
			"site:astro",
			"--app",
			"mobile:expo",
			"--with",
			"vitest",
			"--with",
			"domain",
			"--with",
			"api-client",
			"--with",
			"ui",
			"--with",
			"mobile-ui",
			"--ai",
			"full",
		],
		pr: true,
		scripts: ["changes:check"],
	},
	{
		id: "fastify-database",
		args: [
			"--template",
			"fastify",
			"--with",
			"vitest",
			"--with",
			"database",
			"--with",
			"ci",
			"--with",
			"docker",
			"--with",
			"railway",
			"--with",
			"sentry",
		],
		pr: true,
		scripts: ["railway:typecheck"],
	},
	{
		id: "fastify-auth",
		args: [
			"--template",
			"fastify",
			"--with",
			"security",
			"--with",
			"permissions",
			"--with",
			"email",
			"--with",
			"audit",
			"--with",
			"rate-limit",
			"--with",
			"mcp",
			"--with",
			"ci",
		],
		pr: true,
	},
	{
		id: "fastify-mcp",
		args: ["--template", "fastify", "--with", "mcp", "--with", "vitest"],
		pr: true,
	},
	{
		id: "add-auth-to-monorepo",
		args: ["--app", "api:fastify", "--app", "web:nextjs", "--with", "docker"],
		add: [
			["auth", "--app", "api"],
			["tenancy"],
			["email"],
			["security"],
			["permissions"],
			["audit"],
			["rate-limit"],
			["mcp"],
		],
		pr: false,
	},
	{
		id: "fastify-services",
		args: [
			"--template",
			"fastify",
			"--with",
			"email",
			"--with",
			"storage",
			"--with",
			"jobs",
			"--with",
			"ci",
			"--with",
			"docker",
		],
		pr: true,
	},
	{
		id: "fastify-integrations",
		args: ["--template", "fastify", "--with", "openrouter", "--with", "telegram"],
		add: [["github"]],
		pr: false,
	},
	{
		id: "nextjs-tailwind",
		args: ["--template", "nextjs", "--with", "tailwind"],
		commands: [tailwindInBundle],
		pr: true,
	},
	{
		id: "add-tailwind-to-monorepo",
		args: ["--app", "api:fastify", "--app", "web:nextjs"],
		add: [["tailwind", "--app", "web"]],
		commands: [tailwindInBundle],
		pr: false,
	},
	{
		id: "monorepo-ui-tailwind",
		args: ["--app", "web:nextjs", "--with", "tailwind", "--with", "ui"],
		// The app imports the ui package, so its Button classes must reach the bundle.
		commands: [tailwindInBundle, tailwindUiInBundle],
		pr: false,
	},
	{
		id: "init-monorepo-empty",
		init: true,
		args: ["--shape", "monorepo"],
		add: [
			["app", "api", "--template", "fastify"],
			["database", "--app", "api"],
			["package", "domain"],
			["package", "shared"],
		],
		pr: true,
	},
	{
		id: "init-single",
		init: true,
		args: ["--shape", "single", "--template", "fastify"],
		pr: false,
	},
	{
		id: "add-to-single",
		args: ["--template", "fastify"],
		add: [["vitest"], ["jobs"], ["rate-limit"]],
		pr: true,
	},
	{
		id: "add-to-monorepo",
		args: ["--app", "api:fastify"],
		add: [
			["app", "web", "--template", "nextjs"],
			["app", "mobile", "--template", "expo"],
			["vitest", "--app", "web"],
			["package", "api-client"],
			["database", "--app", "api"],
			["sentry", "--app", "api"],
			["ci"],
		],
		pr: true,
	},
	{
		id: "client-data",
		args: [
			"--app",
			"api:fastify",
			"--app",
			"web:nextjs",
			"--app",
			"mobile:expo",
			"--with",
			"vitest",
			"--with",
			"query",
			"--with",
			"forms",
		],
		pr: true,
	},
	{
		id: "add-client-data",
		args: ["--app", "api:fastify", "--app", "web:nextjs", "--app", "mobile:expo"],
		add: [["query"], ["forms"]],
		pr: false,
	},
	{
		id: "worker-single",
		args: [
			"--template",
			"worker",
			"--with",
			"jobs",
			"--with",
			"openrouter",
			"--with",
			"email",
			"--with",
			"storage",
			"--with",
			"sentry",
			"--with",
			"vitest",
			"--with",
			"ci",
			"--with",
			"docker",
			"--with",
			"railway",
		],
		scripts: ["railway:typecheck"],
		pr: true,
	},
	{
		id: "add-worker-to-monorepo",
		args: ["--app", "api:fastify", "--with", "domain"],
		add: [
			["app", "worker", "--template", "worker"],
			["jobs", "--app", "worker"],
			["vitest", "--app", "worker"],
			["docker"],
			["package", "shared"],
		],
		production: true,
		pr: false,
	},
	{
		id: "auth-clients",
		args: [
			"--app",
			"api:fastify",
			"--app",
			"web:nextjs",
			"--app",
			"mobile:expo",
			"--with",
			"auth",
			"--with",
			"security",
			"--with",
			"tenancy",
			"--with",
			"email",
			"--with",
			"web-auth",
			"--with",
			"mobile-auth",
		],
		pr: true,
	},
	{
		id: "add-auth-clients",
		args: ["--app", "api:fastify", "--app", "web:nextjs", "--app", "mobile:expo"],
		add: [
			["auth", "--app", "api"],
			["web-auth", "--app", "web"],
			["mobile-auth", "--app", "mobile"],
		],
		pr: false,
	},
	{
		id: "docker-monorepo",
		args: [
			"--app",
			"api:fastify",
			"--app",
			"web:nextjs",
			"--app",
			"site:astro",
			"--with",
			"database",
		],
		add: [["docker"], ["railway"]],
		pr: false,
		production: true,
		scripts: ["railway:typecheck"],
	},
	{ id: "fastify-single-minimal", args: ["--template", "fastify", "--ai", "none"], pr: false },
	{ id: "nextjs-single-minimal", args: ["--template", "nextjs", "--ai", "none"], pr: false },
	{ id: "astro-single-minimal", args: ["--template", "astro", "--ai", "none"], pr: false },
	{
		id: "add-playwright-to-astro",
		args: ["--template", "astro"],
		add: [["playwright"]],
		commands: [["pnpm", "exec", "playwright", "install", "chromium"]],
		scripts: ["e2e"],
		pr: false,
	},
	{
		id: "monorepo-minimal",
		args: ["--app", "api:fastify", "--app", "web:nextjs", "--ai", "none"],
		pr: false,
	},
];

/**
 * App templates that run a server and must answer the operational endpoints. The others (Expo)
 * are validated by their build (`expo export`); device runtime is not validated.
 */
export const serverTemplates: ReadonlySet<string> = new Set([
	"astro",
	"fastify",
	"nextjs",
	"worker",
]);
