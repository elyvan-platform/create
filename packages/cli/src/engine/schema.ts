import { z } from "zod";

// Schemas of every file the engine reads or writes: unit manifests (ADR 0002), the version matrix
// (ADR 0004) and the project manifest (ADR 0003). All strict: unknown fields are errors.

export const shapes = ["single", "monorepo"] as const;
export type Shape = (typeof shapes)[number];

export const kebabCase = /^[a-z][a-z0-9-]*$/;
export const scopePattern = /^@[a-z0-9][a-z0-9-]*$/;

const unitId = z.string().regex(kebabCase, "must be kebab-case");
const npmName = z
	.string()
	.regex(
		/^(@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/,
		"must be an npm package name without a version",
	);
const exactVersion = z
	.string()
	.regex(/^\d+\.\d+\.\d+$/, "must be an exact stable version (no ranges, tags or pre-releases)");
const scripts = z.record(z.string().min(1), z.string().min(1));

/** A container service, for `docker-compose.yml` or a CI job; `image` names a `versions/` image. */
export const serviceSchema = z.strictObject({
	image: z.string().min(1),
	environment: z.record(z.string(), z.string()).default({}),
	ports: z.array(z.string().regex(/^\d+:\d+$/)).default([]),
	/** Shell command reporting readiness (exit 0). */
	healthcheck: z.string().min(1).optional(),
	/** What the service is for, for the generated `docs/development.md`. */
	description: z.string().min(1).max(100).optional(),
});
export type Service = z.infer<typeof serviceSchema>;

const ciContribution = z.strictObject({
	services: z.record(z.string().regex(kebabCase), serviceSchema).default({}),
	env: z.record(z.string().regex(/^[A-Z][A-Z0-9_]*$/), z.string()).default({}),
	/** `setup` steps run after `pnpm install`, before the checks; `verify` steps after `build`. */
	steps: z
		.array(
			z.strictObject({
				name: z.string().min(1),
				run: z.string().min(1),
				phase: z.enum(["setup", "verify"]).default("setup"),
			}),
		)
		.default([]),
});
export type CiContribution = z.infer<typeof ciContribution>;

export const envVarSchema = z
	.strictObject({
		name: z.string().regex(/^[A-Z][A-Z0-9_]*$/, "must be UPPER_SNAKE_CASE"),
		kind: z.enum(["string", "url", "port", "int", "boolean", "enum"]),
		values: z.array(z.string().min(1)).min(1).optional(),
		// Longer descriptions would not fit one line of the generated env file (Biome, width 100).
		description: z.string().min(1).max(80),
		default: z.string().optional(),
		example: z.string().optional(),
		required: z.boolean().optional(),
	})
	.superRefine((envVar, context) => {
		const issue = (message: string): void => {
			context.addIssue({ code: "custom", message: `${envVar.name}: ${message}` });
		};
		if ((envVar.kind === "enum") !== (envVar.values !== undefined)) {
			issue('"values" is required for kind "enum" and only allowed there');
		}
		if (envVar.default !== undefined && envVar.required !== undefined) {
			issue('"default" and "required" are mutually exclusive');
		}
		const value = envVar.default;
		if (value === undefined) {
			return;
		}
		const valid = {
			string: value.length > 0,
			url: URL.canParse(value),
			port: /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 65535,
			int: /^-?\d+$/.test(value),
			boolean: value === "true" || value === "false",
			enum: envVar.values?.includes(value) === true,
		}[envVar.kind];
		if (!valid) {
			issue(`default "${value}" is not a valid ${envVar.kind}`);
		}
	});
export type EnvVar = z.infer<typeof envVarSchema>;

const contributions = {
	requires: z.array(unitId).default([]),
	dependencies: z.array(npmName).default([]),
	devDependencies: z.array(npmName).default([]),
	scripts: scripts.default({}),
	env: z.array(envVarSchema).default([]),
	/** Catalogue skills (`ai-kit/skills`) installed wherever the unit is used. */
	skills: z.array(unitId).default([]),
	/** pnpm `allowBuilds` decisions for dependencies with install scripts (pnpm fails otherwise). */
	allowBuilds: z.record(npmName, z.boolean()).default({}),
};

/** What an app block adds only to apps of one template (ADR 0028). */
const templateContributions = z.strictObject({
	dependencies: contributions.dependencies,
	devDependencies: contributions.devDependencies,
	scripts: contributions.scripts,
});

export const templateManifestSchema = z
	.strictObject({
		schemaVersion: z.literal(1),
		id: unitId,
		kind: z.enum(["base", "shape", "app"]),
		title: z.string().min(1),
		description: z.string().min(1),
		target: z.enum(["project", "app"]),
		defaultAppName: unitId.optional(),
		/** App template whose files and contributions this one reuses (ADR 0031); one level. */
		extends: unitId.optional(),
		defaultScripts: scripts.default({}),
		/** Engine-owned module that imports every block file in `src/instrument/`; preloaded with `node --import`. */
		instrumentationIndex: z.string().min(1).optional(),
		/** Engine-owned stylesheet that imports every block file in the `styles/` folder next to it. */
		stylesIndex: z.string().min(1).optional(),
		/**
		 * Engine-owned module whose `Providers` wraps the app in every provider module that blocks add
		 * to the `providers/` folder next to it.
		 */
		providersIndex: z.string().min(1).optional(),
		/**
		 * Prefix of the variables the bundler inlines in client code (Expo: `EXPO_PUBLIC_`). Every
		 * variable of the app must use it, and the engine generates `src/env/public.ts` reading each
		 * one literally.
		 */
		publicEnvPrefix: z
			.string()
			.regex(/^[A-Z][A-Z0-9_]*_$/)
			.optional(),
		...contributions,
	})
	.superRefine((manifest, context) => {
		const app = manifest.kind === "app";
		if (manifest.extends !== undefined) {
			if (!app) {
				context.addIssue({ code: "custom", message: '"extends" is for app templates' });
			}
			const inherited = {
				requires: manifest.requires.length,
				dependencies: manifest.dependencies.length,
				devDependencies: manifest.devDependencies.length,
				scripts: Object.keys(manifest.scripts).length,
				defaultScripts: Object.keys(manifest.defaultScripts).length,
				env: manifest.env.length,
				allowBuilds: Object.keys(manifest.allowBuilds).length,
				instrumentationIndex: manifest.instrumentationIndex?.length ?? 0,
				stylesIndex: manifest.stylesIndex?.length ?? 0,
				providersIndex: manifest.providersIndex?.length ?? 0,
				publicEnvPrefix: manifest.publicEnvPrefix?.length ?? 0,
			};
			for (const [field, size] of Object.entries(inherited)) {
				if (size > 0) {
					context.addIssue({
						code: "custom",
						message: `"${field}" is inherited from the extended template`,
					});
				}
			}
		}
		if (app !== (manifest.target === "app")) {
			context.addIssue({ code: "custom", message: 'only app templates use target "app"' });
		}
		if (app !== (manifest.defaultAppName !== undefined)) {
			context.addIssue({
				code: "custom",
				message: '"defaultAppName" is required for app templates only',
			});
		}
		if (!app && manifest.providersIndex !== undefined) {
			context.addIssue({ code: "custom", message: '"providersIndex" is for app templates' });
		}
		if (!app && manifest.publicEnvPrefix !== undefined) {
			context.addIssue({ code: "custom", message: '"publicEnvPrefix" is for app templates' });
		}
		if (!app && (manifest.env.length > 0 || Object.keys(manifest.defaultScripts).length > 0)) {
			context.addIssue({
				code: "custom",
				message: '"env" and "defaultScripts" are for app templates',
			});
		}
	});
export type TemplateManifest = z.infer<typeof templateManifestSchema>;

export const blockManifestSchema = z
	.strictObject({
		schemaVersion: z.literal(1),
		id: unitId,
		kind: z.enum(["package", "capability", "service", "integration"]),
		title: z.string().min(1),
		description: z.string().min(1),
		target: z.enum(["project", "app", "package"]),
		supports: z.strictObject({
			templates: z.array(unitId).min(1),
			shapes: z.array(z.enum(shapes)).min(1),
		}),
		...contributions,
		perTemplate: z.record(unitId, templateContributions).default({}),
		/** App blocks that cannot be applied to the same app as this one (ADR 0028). */
		conflicts: z.array(unitId).default([]),
		/** Development services merged into the generated `docker-compose.yml`. */
		compose: z.record(z.string().regex(kebabCase), serviceSchema).default({}),
		/** Services, environment and steps merged into the generated CI workflow. */
		ci: ciContribution.default({ services: {}, env: {}, steps: [] }),
		/** Scripts run in each app the block is added to, after installing (e.g. `db:generate`). */
		afterInstall: z.array(z.string().min(1)).default([]),
		/** Scripts to run once in each app after the services start, before `pnpm dev` (e.g. `db:migrate`). */
		setup: z.array(z.string().min(1)).default([]),
		/** What each of the block's scripts does, for the generated `docs/development.md`. */
		scriptDescriptions: z.record(z.string().min(1), z.string().min(1).max(100)).default({}),
	})
	.superRefine((manifest, context) => {
		if (manifest.env.length > 0 && manifest.target !== "app") {
			context.addIssue({
				code: "custom",
				message: '"env" is only allowed on blocks with target "app"',
			});
		}
		if (manifest.target === "package" && manifest.supports.shapes.includes("single")) {
			context.addIssue({ code: "custom", message: 'blocks with target "package" need a monorepo' });
		}
		if (manifest.afterInstall.length > 0 && manifest.target !== "app") {
			context.addIssue({ code: "custom", message: '"afterInstall" is only allowed on app blocks' });
		}
		if (manifest.setup.length > 0 && manifest.target !== "app") {
			context.addIssue({ code: "custom", message: '"setup" is only allowed on app blocks' });
		}
		const overlays = Object.entries(manifest.perTemplate);
		if (manifest.target !== "app" && (overlays.length > 0 || manifest.conflicts.length > 0)) {
			context.addIssue({
				code: "custom",
				message: '"perTemplate" and "conflicts" are only allowed on app blocks',
			});
		}
		for (const [template] of overlays) {
			if (!manifest.supports.templates.includes(template)) {
				context.addIssue({
					code: "custom",
					message: `perTemplate.${template}: not a template the block supports`,
				});
			}
		}
		const scriptNames = new Set(
			[manifest, ...overlays.map(([, overlay]) => overlay)].flatMap((part) =>
				Object.keys(part.scripts),
			),
		);
		for (const name of Object.keys(manifest.scriptDescriptions)) {
			if (!scriptNames.has(name)) {
				context.addIssue({
					code: "custom",
					message: `scriptDescriptions.${name}: not a script of the block`,
				});
			}
		}
		// Package scripts (check, typecheck, test) are the workspace's usual ones.
		if (manifest.target !== "package") {
			for (const name of scriptNames) {
				if (manifest.scriptDescriptions[name] === undefined) {
					context.addIssue({
						code: "custom",
						message: `script "${name}" needs a scriptDescriptions entry`,
					});
				}
			}
		}
	});
export type BlockManifest = z.infer<typeof blockManifestSchema>;

export const versionMatrixSchema = z
	.strictObject({
		schemaVersion: z.literal(1),
		runtime: z.strictObject({
			node: z.string().regex(/^\d+$/, "must be a major version"),
			pnpm: exactVersion,
		}),
		packages: z.record(npmName, exactVersion),
		families: z.record(z.string(), z.array(npmName).min(2)),
		/** GitHub Actions used by generated workflows, by major tag (e.g. `v7`). */
		actions: z
			.record(z.string(), z.string().regex(/^v\d+$/, "must be a major tag like v7"))
			.default({}),
		/** Container images used by generated files, by exact tag. */
		images: z
			.record(z.string(), z.string().regex(/^v?\d+(\.\d+)*(-[a-z0-9]+)?$/, "must be an exact tag"))
			.default({}),
	})
	.superRefine((matrix, context) => {
		for (const [family, members] of Object.entries(matrix.families)) {
			for (const member of members) {
				if (!(member in matrix.packages)) {
					context.addIssue({
						code: "custom",
						message: `family "${family}" lists ${member}, which has no version in "packages"`,
					});
				}
			}
		}
	});
export type VersionMatrix = z.infer<typeof versionMatrixSchema>;

export const agents = ["claude-code", "codex", "copilot"] as const;
export type Agent = (typeof agents)[number];
export const aiLevels = ["none", "standard", "full"] as const;
export type AiLevel = (typeof aiLevels)[number];

export const aiSectionSchema = z.strictObject({
	level: z.enum(aiLevels),
	agents: z.array(z.enum(agents)),
	skills: z.array(unitId),
	prompts: z.array(unitId),
});
export type AiSection = z.infer<typeof aiSectionSchema>;

export const kitManifestSchema = z.strictObject({
	schemaVersion: z.literal(1),
	skills: z.record(unitId, z.enum(["stack", "process"])),
});

export const projectManifestSchema = z.strictObject({
	schemaVersion: z.literal(1),
	name: unitId,
	shape: z.enum(shapes),
	scope: z.string().regex(scopePattern).nullable(),
	generator: z.strictObject({ cli: z.string().min(1) }),
	apps: z.array(z.strictObject({ name: unitId, template: unitId, path: z.string().min(1) })),
	packages: z.array(z.strictObject({ name: unitId, block: unitId, path: z.string().min(1) })),
	blocks: z.array(
		z.strictObject({
			id: unitId,
			target: z.enum(["project", "app"]),
			app: unitId.optional(),
		}),
	),
	ai: aiSectionSchema.nullable(),
});
export type ProjectManifest = z.infer<typeof projectManifestSchema>;
