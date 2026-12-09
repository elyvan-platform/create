import { existsSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { CliError } from "../errors.js";
import { type AiOptions, planAiKit } from "./ai.js";
import { type DevelopmentScript, developmentDocPath, renderDevelopment } from "./development.js";
import {
	type EnvUnit,
	renderEnvExample,
	renderEnvIndex,
	renderEnvPublic,
	renderEnvUnit,
} from "./env.js";
import { EngineError } from "./errors.js";
import { formatJson } from "./format.js";
import type { Kit } from "./kit.js";
import { productionComposePath, renderProductionCompose } from "./production.js";
import { railwayServicesPath, renderRailwayServices } from "./railway.js";
import { listFiles, outputPath, type Placeholders, render } from "./render.js";
import {
	type CiContribution,
	kebabCase,
	type ProjectManifest,
	type Service,
	type Shape,
	type VersionMatrix,
} from "./schema.js";
import { mergeServices, renderCi, renderCompose } from "./services.js";
import { forTemplate, templateChain, type Unit, type Units } from "./units.js";

// Turns a project specification into a plan: every file of the new project with its final content.
// Nothing is written here (ADR 0002: plan, validate as a whole, then apply).

export type AppSpec = {
	readonly name: string;
	readonly template: string;
	/** Blocks applied to this app only (`elyvan add <block> --app <name>`, and `elyvan.json`). */
	readonly blocks?: readonly string[];
};

export type ProjectSpec = {
	readonly name: string;
	readonly shape: Shape;
	/** Internal package scope (`@acme`); monorepo only. */
	readonly scope: string | null;
	readonly apps: readonly AppSpec[];
	/** Blocks requested by the user; app blocks apply to every app that supports them. */
	readonly blocks: readonly string[];
	/** Names of generic internal packages (ADR 0031); monorepo only. */
	readonly packages?: readonly string[];
	/** AI kit to generate; absent leaves `ai: null` in the manifest. */
	readonly ai?: AiOptions;
};

/** A file with its content, or a symbolic link to `target` (relative to the link's folder). */
export type PlannedFile =
	| { readonly path: string; readonly content: string }
	| { readonly path: string; readonly target: string };

export type Plan = {
	readonly files: readonly PlannedFile[];
	readonly manifest: ProjectManifest;
};

export type PlanContext = {
	readonly units: Units;
	readonly versions: VersionMatrix;
	readonly cliVersion: string;
	/** Required when the specification asks for an AI kit. */
	readonly kit?: Kit;
};

/** The block behind every generic package; each of its instances has its own name (ADR 0031). */
export const genericPackageBlock = "package";

type Application = {
	/** Name of a generic package; absent for every other unit. */
	readonly instance?: string;
	readonly unit: Unit;
	readonly root: string;
	readonly app: AppSpec | null;
	readonly values: Placeholders;
};

type PackageJson = {
	readonly fields: Record<string, unknown>;
	readonly scripts: Map<string, string>;
	readonly dependencies: Map<string, string>;
	readonly devDependencies: Map<string, string>;
};

const reservedPackageJsonFields = ["scripts", "dependencies", "devDependencies"];
// Leading package.json fields, in this order; other fields follow in the order units added them.
const leadingPackageJsonFields = [
	"name",
	"version",
	"private",
	"type",
	"packageManager",
	"engines",
];

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sameJson(left: unknown, right: unknown): boolean {
	return JSON.stringify(left) === JSON.stringify(right);
}

/** Deep-merges `source` into `target`; differing values for the same key are a conflict. */
function mergeJson(
	target: Record<string, unknown>,
	source: Record<string, unknown>,
	where: string,
): void {
	for (const [key, value] of Object.entries(source)) {
		const current = target[key];
		if (current === undefined) {
			target[key] = value;
		} else if (isRecord(current) && isRecord(value)) {
			mergeJson(current, value, `${where}.${key}`);
		} else if (!sameJson(current, value)) {
			throw new EngineError(`Conflicting values for ${where}.${key}.`);
		}
	}
}

function appRoot(spec: ProjectSpec, app: AppSpec): string {
	return spec.shape === "single" ? "." : `apps/${app.name}`;
}

function packageName(spec: ProjectSpec, name: string): string {
	return spec.scope === null ? name : `${spec.scope}/${name}`;
}

function topologicalOrder(ids: ReadonlySet<string>, units: Units): string[] {
	const order: string[] = [];
	const state = new Map<string, "visiting" | "done">();
	const visit = (id: string, path: readonly string[]): void => {
		if (state.get(id) === "done") {
			return;
		}
		if (state.get(id) === "visiting") {
			throw new EngineError(`Block dependency cycle: ${[...path, id].join(" → ")}.`);
		}
		state.set(id, "visiting");
		const requires = [...(units.blocks.get(id)?.requires ?? [])].sort();
		for (const required of requires) {
			visit(required, [...path, id]);
		}
		state.set(id, "done");
		order.push(id);
	};
	for (const id of [...ids].sort()) {
		visit(id, []);
	}
	return order;
}

function validateSpec(spec: ProjectSpec, units: Units): void {
	if (!units.shapes.has(spec.shape)) {
		throw new CliError(`Unknown shape: ${spec.shape}.`, { hint: "Use single or monorepo." });
	}
	// A monorepo may start without apps (`elyvan init`, ADR 0027); `elyvan add app` fills it.
	if (spec.apps.length === 0 && spec.shape === "single") {
		throw new CliError("A single-app project needs an app.");
	}
	if (spec.shape === "single" && spec.apps.length !== 1) {
		throw new CliError("A single-app project has exactly one app.", {
			hint: "Use --shape monorepo for several apps.",
		});
	}
	if ((spec.shape === "monorepo") !== (spec.scope !== null)) {
		throw new CliError("A package scope is required for monorepos and only allowed there.");
	}
	const names = new Set<string>();
	for (const app of spec.apps) {
		if (!units.apps.has(app.template)) {
			throw new CliError(`Unknown template: ${app.template}.`, {
				hint: `Available templates: ${[...units.apps.keys()].join(", ")}.`,
			});
		}
		if (names.has(app.name)) {
			throw new CliError(`Duplicate app name: ${app.name}.`);
		}
		names.add(app.name);
	}
	const packages = new Set<string>();
	for (const name of spec.packages ?? []) {
		if (!kebabCase.test(name)) {
			throw new CliError(`Package name "${name}" must be kebab-case.`);
		}
		if (units.blocks.get(name)?.target === "package") {
			throw new CliError(`Package name "${name}" is reserved for the ${name} block.`);
		}
		if (packages.has(name)) {
			throw new CliError(`Duplicate package name: ${name}.`);
		}
		packages.add(name);
	}
	for (const id of [...spec.blocks, ...spec.apps.flatMap((app) => app.blocks ?? [])]) {
		if (id === genericPackageBlock) {
			throw new CliError("The package block needs a name.", {
				hint: "Run `elyvan add package <name>`.",
			});
		}
		if (!units.blocks.has(id)) {
			throw new CliError(`Unknown block: ${id}.`, {
				hint: `Available blocks: ${[...units.blocks.keys()].join(", ")}.`,
			});
		}
	}
}

type Selection = {
	readonly order: readonly string[];
	readonly appBlocks: ReadonlyMap<string, ReadonlySet<string>>;
	readonly sharedBlocks: ReadonlySet<string>;
};

/** Resolves requested and required blocks, and which apps each app block applies to. */
function selectBlocks(spec: ProjectSpec, units: Units): Selection {
	const appBlocks = new Map(spec.apps.map((app) => [app.name, new Set<string>()]));
	const sharedBlocks = new Set<string>();
	const all = new Set<string>();

	const add = (id: string, app: AppSpec | null, origin: string): void => {
		const block = units.blocks.get(id);
		if (block === undefined || block.supports === null) {
			throw new EngineError(`${origin} requires unknown block "${id}".`);
		}
		if (!block.supports.shapes.includes(spec.shape)) {
			throw new CliError(`Block ${id} does not support ${spec.shape} projects.`, {
				hint: `${id} supports: ${block.supports.shapes.join(", ")}.`,
			});
		}
		let targets: readonly (AppSpec | null)[] = [null];
		if (block.target === "app") {
			const candidates = app === null ? spec.apps : [app];
			const supported = candidates.filter((candidate) =>
				block.supports?.templates.includes(candidate.template),
			);
			if (supported.length === 0) {
				const templates = [...new Set(candidates.map((candidate) => candidate.template))];
				throw new CliError(`Block ${id} does not support ${templates.join(", ")}.`, {
					hint: `${id} supports: ${block.supports.templates.join(", ")}.`,
				});
			}
			targets = supported;
		}
		for (const target of targets) {
			const applied = target === null ? sharedBlocks : appBlocks.get(target.name);
			if (applied === undefined || applied.has(id)) {
				continue;
			}
			applied.add(id);
			all.add(id);
			for (const required of block.requires) {
				add(required, block.target === "app" ? target : null, id);
			}
		}
	};

	const shape = units.shapes.get(spec.shape);
	for (const required of shape?.requires ?? []) {
		add(required, null, spec.shape);
	}
	for (const app of spec.apps) {
		for (const required of units.apps.get(app.template)?.requires ?? []) {
			add(required, app, app.template);
		}
	}
	for (const app of spec.apps) {
		for (const id of app.blocks ?? []) {
			add(id, app, app.name);
		}
	}
	for (const id of spec.blocks) {
		add(id, null, "--with");
	}
	if ((spec.packages?.length ?? 0) > 0) {
		add(genericPackageBlock, null, "packages");
	}
	for (const [app, applied] of appBlocks) {
		for (const id of applied) {
			const other = units.blocks.get(id)?.conflicts.find((conflict) => applied.has(conflict));
			if (other !== undefined) {
				throw new CliError(`Block ${id} cannot be used with ${other} in app ${app}.`, {
					hint: "Leave one of them out, or add the block to another app with --app.",
				});
			}
		}
	}
	return { order: topologicalOrder(all, units), appBlocks, sharedBlocks };
}

function applications(
	spec: ProjectSpec,
	context: PlanContext,
	selection: Selection,
): Application[] {
	const { units, versions } = context;
	const common = {
		name: spec.name,
		scope: spec.scope ?? "",
		nodeVersion: versions.runtime.node,
		pnpmVersion: versions.runtime.pnpm,
		nodeImage: versions.images.node === undefined ? "" : `node:${versions.images.node}`,
	};
	const project = { ...common, packageName: spec.name };
	const forApp = (app: AppSpec) => ({
		...common,
		appName: app.name,
		packageName: spec.shape === "single" ? spec.name : packageName(spec, app.name),
		tsconfigBase:
			spec.shape === "single" ? "./tsconfig.base.json" : `${spec.scope}/config/tsconfig.base.json`,
		appPath: appRoot(spec, app),
		// A name unique across projects, for platforms with one namespace per account.
		deployName: spec.shape === "single" ? spec.name : `${spec.name}-${app.name}`,
		// pnpm arguments that restrict install and build to the app and its workspace dependencies.
		pnpmFilter: spec.shape === "single" ? "" : ` --filter "${packageName(spec, app.name)}..."`,
	});
	const shape = units.shapes.get(spec.shape);
	if (shape === undefined) {
		throw new EngineError(`Missing shape ${spec.shape}.`);
	}

	const result: Application[] = [
		{ unit: units.base, root: ".", app: null, values: project },
		{ unit: shape, root: ".", app: null, values: project },
	];
	for (const app of spec.apps) {
		const unit = units.apps.get(app.template);
		if (unit === undefined) {
			throw new EngineError(`Missing template ${app.template}.`);
		}
		result.push({ unit, root: appRoot(spec, app), app, values: forApp(app) });
	}
	for (const id of selection.order) {
		const unit = units.blocks.get(id);
		if (unit === undefined) {
			throw new EngineError(`Missing block ${id}.`);
		}
		if (unit.target === "app") {
			for (const app of spec.apps) {
				if (selection.appBlocks.get(app.name)?.has(id) === true) {
					result.push({
						unit: forTemplate(unit, templateChain(units, app.template)),
						root: appRoot(spec, app),
						app,
						values: forApp(app),
					});
				}
			}
		} else if (unit.target === "package") {
			const generic = id === genericPackageBlock;
			for (const name of generic ? (spec.packages ?? []) : [id]) {
				const values = {
					...common,
					packageName: packageName(spec, name),
					tsconfigBase: `${spec.scope}/config/tsconfig.base.json`,
				};
				const instance = generic ? { instance: name } : {};
				result.push({ unit, root: `packages/${name}`, app: null, values, ...instance });
			}
		} else {
			result.push({ unit, root: ".", app: null, values: project });
		}
	}
	return result;
}

/** Builds the full plan for a new project. Throws `CliError` for invalid specifications. */
export function planProject(spec: ProjectSpec, context: PlanContext): Plan {
	const { units, versions } = context;
	validateSpec(spec, units);
	const selection = selectBlocks(spec, units);
	const packageNames = new Set(spec.apps.map((app) => app.name));
	const blockPackages = selection.order.filter(
		(id) => units.blocks.get(id)?.target === "package" && id !== genericPackageBlock,
	);
	for (const id of [...blockPackages, ...(spec.packages ?? [])]) {
		if (packageNames.has(id)) {
			throw new CliError(`The app name "${id}" is taken by the ${id} package.`, {
				hint: "Choose another app name.",
			});
		}
	}
	const applied = applications(spec, context, selection);

	const files = new Map<string, string>();
	const packageJsons = new Map<string, PackageJson>();
	const at = (root: string, path: string): string => posix.normalize(posix.join(root, path));
	const addFile = (path: string, content: string, owner: string): void => {
		// Several blocks may ship the same shared file (e.g. a test helper), byte for byte.
		const existing = files.get(path);
		if (existing !== undefined && existing !== content) {
			throw new EngineError(`${owner} writes ${path}, which another unit already writes.`);
		}
		files.set(path, content);
	};
	const packageJsonAt = (root: string, owner: string): PackageJson => {
		const manifest = packageJsons.get(at(root, "package.json"));
		if (manifest === undefined) {
			throw new EngineError(
				`${owner} contributes to ${at(root, "package.json")}, which no unit creates.`,
			);
		}
		return manifest;
	};

	for (const { unit, root, app, values } of applied) {
		const parent = unit.extends === null ? undefined : units.apps.get(unit.extends);
		const sources = [
			...(parent === undefined ? [] : [join(parent.dir, "files")]),
			join(unit.dir, "files"),
		];
		if (unit.source === "block" && app !== null) {
			// The template's own variant, or else the one of the template it extends.
			const chain = templateChain(units, app.template);
			const variants = (dir: string) =>
				chain
					.map((template) => join(dir, "variants", template))
					.filter((candidate) => existsSync(candidate))
					.slice(0, 1);
			sources.push(...variants(unit.dir));
			// `with/<block>/`: files that apply only where that block is applied too.
			const together = selection.appBlocks.get(app.name);
			for (const other of unit.with) {
				if (together?.has(other) === true || selection.sharedBlocks.has(other)) {
					const dir = join(unit.dir, "with", other);
					sources.push(join(dir, "files"), ...variants(dir));
				}
			}
		}
		for (const source of sources) {
			for (const file of listFiles(source)) {
				const output = outputPath(file);
				const raw = readFileSync(join(source, file), "utf8");
				const content = output.template ? render(raw, values, join(source, file)) : raw;
				const path = at(root, output.path);
				if (posix.basename(path) === "package.json") {
					const fields: unknown = JSON.parse(content);
					if (!isRecord(fields) || reservedPackageJsonFields.some((field) => field in fields)) {
						throw new EngineError(
							`${join(source, file)} must be an object without ${reservedPackageJsonFields.join(", ")} (declare them in the manifest).`,
						);
					}
					const existing = packageJsons.get(path);
					if (existing === undefined) {
						if (files.has(path)) {
							throw new EngineError(
								`${unit.id} writes ${path}, which another unit already writes.`,
							);
						}
						packageJsons.set(path, {
							fields,
							scripts: new Map(),
							dependencies: new Map(),
							devDependencies: new Map(),
						});
					} else {
						mergeJson(existing.fields, fields, path);
					}
				} else if (path.endsWith(".json")) {
					addFile(path, formatJson(JSON.parse(content)), unit.id);
				} else {
					addFile(path, content, unit.id);
				}
			}
		}
		const manifest = packageJsonAt(root, unit.id);
		for (const [name, command] of Object.entries(unit.scripts)) {
			const current = manifest.scripts.get(name);
			if (current !== undefined && current !== command) {
				throw new EngineError(
					`${unit.id} redefines the "${name}" script of ${at(root, "package.json")}.`,
				);
			}
			manifest.scripts.set(name, command);
		}
		for (const name of unit.dependencies) {
			manifest.dependencies.set(name, "catalog:");
		}
		for (const name of unit.devDependencies) {
			manifest.devDependencies.set(name, "catalog:");
		}
	}

	// Every package except the config package itself extends the shared tsconfig.
	for (const { unit, root } of applied) {
		if (unit.id !== "config" && unit.target === "package") {
			packageJsonAt(root, unit.id).devDependencies.set(packageName(spec, "config"), "workspace:*");
		}
	}

	// An app depends on the packages its blocks require (ADR 0030).
	for (const app of spec.apps) {
		for (const id of selection.appBlocks.get(app.name) ?? []) {
			for (const required of units.blocks.get(id)?.requires ?? []) {
				if (units.blocks.get(required)?.target === "package") {
					packageJsonAt(appRoot(spec, app), id).dependencies.set(
						packageName(spec, required),
						"workspace:*",
					);
				}
			}
		}
	}

	for (const app of spec.apps) {
		const template = units.apps.get(app.template);
		const root = appRoot(spec, app);
		const manifest = packageJsonAt(root, app.template);
		for (const [name, command] of Object.entries(template?.defaultScripts ?? {})) {
			if (!manifest.scripts.has(name)) {
				manifest.scripts.set(name, command);
			}
		}
		if (spec.shape === "monorepo") {
			manifest.devDependencies.set(packageName(spec, "config"), "workspace:*");
		}

		if (template?.instrumentationIndex != null) {
			const index = at(root, template.instrumentationIndex);
			const folder = `${posix.join(posix.dirname(index), "instrument")}/`;
			const modules = [...files.keys()]
				.filter((path) => path.startsWith(folder) && path.endsWith(".ts"))
				.map((path) => `./${posix.relative(posix.dirname(index), path)}`)
				.sort();
			addFile(index, renderInstrumentationIndex(modules), "engine");
		}

		if (template?.stylesIndex != null) {
			const index = at(root, template.stylesIndex);
			const folder = `${posix.join(posix.dirname(index), "styles")}/`;
			const sheets = [...files.keys()]
				.filter((path) => path.startsWith(folder) && path.endsWith(".css"))
				.map((path) => `./${posix.relative(posix.dirname(index), path)}`)
				.sort();
			addFile(index, renderStylesIndex(sheets), "engine");
		}

		if (template?.providersIndex != null) {
			const index = at(root, template.providersIndex);
			const folder = `${posix.join(posix.dirname(index), "providers")}/`;
			// One dot only, so that tests next to a provider are not providers.
			const names = [...files.keys()]
				.filter((path) => path.startsWith(folder))
				.map((path) => path.slice(folder.length))
				.filter((name) => /^[^./]+\.tsx$/.test(name))
				.map((name) => name.slice(0, -".tsx".length))
				.sort();
			addFile(index, renderProvidersIndex(names), "engine");
		}

		const envUnits: EnvUnit[] = applied
			.filter((entry) => entry.app?.name === app.name && entry.unit.env.length > 0)
			.map((entry) => ({ id: entry.unit.id, vars: entry.unit.env }));
		if (selection.appBlocks.get(app.name)?.has("env") === true) {
			for (const unit of envUnits) {
				addFile(at(root, `src/env/${unit.id}.ts`), renderEnvUnit(unit), "env");
			}
			addFile(at(root, "src/env/index.ts"), renderEnvIndex(envUnits), "env");
			addFile(at(root, ".env.example"), renderEnvExample(envUnits), "env");
			const prefix = template?.publicEnvPrefix;
			if (prefix != null) {
				for (const unit of envUnits) {
					for (const envVar of unit.vars) {
						if (!envVar.name.startsWith(prefix)) {
							throw new EngineError(
								`${unit.id}: ${envVar.name} must start with ${prefix} in ${app.name} (${app.template}).`,
							);
						}
					}
				}
				addFile(at(root, "src/env/public.ts"), renderEnvPublic(envUnits), "env");
			}
		} else if (envUnits.length > 0) {
			throw new EngineError(
				`${app.template} declares environment variables without the env block.`,
			);
		}
	}

	// Development services and CI contributions; `{{name}}` in values is the project name.
	const named = (values: Readonly<Record<string, string>>): Record<string, string> =>
		Object.fromEntries(
			Object.entries(values).map(([key, value]) => [key, value.replaceAll("{{name}}", spec.name)]),
		);
	const withName = (services: Readonly<Record<string, Service>>): Record<string, Service> =>
		Object.fromEntries(
			Object.entries(services).map(([key, service]) => [
				key,
				{ ...service, environment: named(service.environment) },
			]),
		);
	const composeServices = new Map<string, Service>();
	const ciContributions: CiContribution[] = [];
	for (const { unit } of applied) {
		mergeServices(composeServices, withName(unit.compose), unit.id);
		ciContributions.push({
			...unit.ci,
			services: withName(unit.ci.services),
			env: named(unit.ci.env),
		});
	}
	const compose = renderCompose(composeServices, versions);
	if (compose !== null) {
		addFile("docker-compose.yml", compose, "engine");
	}

	const appHas = (app: AppSpec, id: string) => selection.appBlocks.get(app.name)?.has(id) === true;
	const productionApps = spec.apps
		.filter((app) => appHas(app, "docker"))
		.map((app) => ({
			name: app.name,
			path: appRoot(spec, app),
			database: appHas(app, "database"),
		}));
	const production = renderProductionCompose(spec.name, productionApps, versions);
	if (production !== null) {
		addFile(productionComposePath, production, "engine");
	}

	// Script descriptions are per name: blocks sharing a script (test:integration) describe it alike.
	const described = (units: readonly Unit[]): DevelopmentScript[] => {
		const scripts = new Map<string, string>();
		for (const unit of units) {
			for (const [name, description] of Object.entries(unit.scriptDescriptions)) {
				if (!scripts.has(name)) {
					scripts.set(name, description);
				}
			}
		}
		return [...scripts].map(([name, description]) => ({ name, description }));
	};
	const appUnits = (app: AppSpec) =>
		applied.filter((entry) => entry.app?.name === app.name).map((entry) => entry.unit);
	addFile(
		developmentDocPath,
		renderDevelopment({
			services: composeServices,
			apps: spec.apps.map((app) => ({
				name: app.name,
				path: appRoot(spec, app),
				env: selection.appBlocks.get(app.name)?.has("env") === true,
				setup: [...new Set(appUnits(app).flatMap((unit) => unit.setup))],
				scripts: described(appUnits(app)),
			})),
			project: described(
				applied
					.filter((entry) => entry.app === null && entry.unit.target === "project")
					.map((entry) => entry.unit),
			),
			production: productionApps,
		}),
		"engine",
	);
	if (selection.sharedBlocks.has("ci")) {
		addFile(".github/workflows/ci.yml", renderCi(ciContributions, versions), "engine");
	}

	let manifest = projectManifest(spec, context, selection, applied);
	if (selection.sharedBlocks.has("railway")) {
		const appsWith = (id: string) =>
			spec.apps
				.filter((app) => selection.appBlocks.get(app.name)?.has(id) === true)
				.map((app) => app.name);
		addFile(
			railwayServicesPath,
			renderRailwayServices(manifest, appsWith("docker"), appsWith("database")),
			"engine",
		);
	}
	const links: PlannedFile[] = [];
	if (spec.ai !== undefined) {
		if (context.kit === undefined) {
			throw new EngineError("An AI kit was requested without the kit catalogue.");
		}
		const aiPlan = planAiKit(manifest, { units, versions, kit: context.kit }, spec.ai);
		for (const file of aiPlan.files) {
			if ("target" in file) {
				links.push(file);
			} else {
				addFile(file.path, file.content, "ai-kit");
			}
		}
		const root = packageJsonAt(".", "ai-kit");
		for (const [name, command] of Object.entries(aiPlan.scripts)) {
			if (root.scripts.has(name)) {
				throw new EngineError(`The AI kit redefines the "${name}" script.`);
			}
			root.scripts.set(name, command);
		}
		manifest = { ...manifest, ai: aiPlan.ai };
	}

	const catalog = new Map<string, string>();
	for (const [path, packageJson] of packageJsons) {
		const sorted = (entries: Map<string, string>) =>
			entries.size === 0
				? undefined
				: Object.fromEntries([...entries].sort(([left], [right]) => (left < right ? -1 : 1)));
		const leading = leadingPackageJsonFields.filter((field) => field in packageJson.fields);
		const document = {
			...Object.fromEntries(leading.map((field) => [field, packageJson.fields[field]])),
			...packageJson.fields,
			scripts: packageJson.scripts.size === 0 ? undefined : Object.fromEntries(packageJson.scripts),
			dependencies: sorted(packageJson.dependencies),
			devDependencies: sorted(packageJson.devDependencies),
		};
		addFile(path, formatJson(document), "engine");
		for (const [name, specifier] of [...packageJson.dependencies, ...packageJson.devDependencies]) {
			if (specifier !== "catalog:") {
				continue;
			}
			const version = versions.packages[name];
			if (version === undefined) {
				throw new EngineError(`${name} (used in ${path}) has no version in versions/matrix.json.`);
			}
			catalog.set(name, version);
		}
	}
	const allowBuilds = new Map<string, boolean>();
	for (const { unit } of applied) {
		for (const [name, allowed] of Object.entries(unit.allowBuilds)) {
			if (allowBuilds.has(name) && allowBuilds.get(name) !== allowed) {
				throw new EngineError(`${unit.id} sets allowBuilds.${name} differently from another unit.`);
			}
			allowBuilds.set(name, allowed);
		}
	}
	addFile("pnpm-workspace.yaml", renderWorkspace(spec.shape, catalog, allowBuilds), "engine");

	addFile("elyvan.json", formatJson(manifest), "engine");

	return {
		files: [...[...files].map(([path, content]) => ({ path, content })), ...links].sort(
			(left, right) => (left.path < right.path ? -1 : 1),
		),
		manifest,
	};
}

function renderInstrumentationIndex(modules: readonly string[]): string {
	return [
		"// Generated by elyvan: `elyvan add` rewrites this file. Every module in src/instrument/ runs",
		"// before the app starts (`node --import`), e.g. to set up error tracking.",
		...(modules.length === 0 ? ["export {};"] : modules.map((path) => `import "${path}";`)),
		"",
	].join("\n");
}

function renderStylesIndex(sheets: readonly string[]): string {
	return [
		"/* Generated by elyvan: `elyvan add` rewrites this file. It imports the stylesheets that blocks",
		"   add to styles/. Import your own global CSS from the layout instead of editing this file. */",
		...sheets.map((path) => `@import "${path}";`),
		"",
	].join("\n");
}

/** `names` are the kebab-case modules of `providers/`, the first one outermost. */
function renderProvidersIndex(names: readonly string[]): string {
	const components = names.map((name) => {
		if (!kebabCase.test(name)) {
			throw new EngineError(`providers/${name}.tsx must have a kebab-case name.`);
		}
		const pascal = name.replace(/(^|-)([a-z0-9])/g, (_, __, letter) => letter.toUpperCase());
		return `${pascal}Provider`;
	});
	const nest = (level: number, indent: string): string[] => {
		const component = components[level];
		if (level === components.length - 1) {
			return [`${indent}<${component}>{children}</${component}>`];
		}
		return [
			`${indent}<${component}>`,
			...nest(level + 1, `${indent}\t`),
			`${indent}</${component}>`,
		];
	};
	let body = ["\treturn children;"];
	if (components.length === 1) {
		body = [`\treturn ${nest(0, "").join("")};`];
	} else if (components.length > 1) {
		body = ["\treturn (", ...nest(0, "\t\t"), "\t);"];
	}
	return [
		"// Generated by elyvan: `elyvan add` rewrites this file. It wraps the app in the providers that",
		"// blocks add to the providers/ folder, the first file outermost. Wrap your own providers in the",
		"// layout instead of editing this file.",
		'import type { ReactNode } from "react";',
		...names.map(
			(name, index) =>
				`import { Provider as ${components[index]} } from "./providers/${name}.tsx";`,
		),
		"",
		"type Props = {",
		"\treadonly children: ReactNode;",
		"};",
		"",
		"export function Providers({ children }: Props): ReactNode {",
		...body,
		"}",
		"",
	].join("\n");
}

function yamlKey(name: string): string {
	return /^[a-z0-9][a-z0-9._-]*$/.test(name) ? name : JSON.stringify(name);
}

function yamlSection(name: string, entries: ReadonlyMap<string, string | boolean>): string[] {
	if (entries.size === 0) {
		return [];
	}
	const lines = [...entries]
		.sort(([left], [right]) => (left < right ? -1 : 1))
		.map(([key, value]) => `  ${yamlKey(key)}: ${String(value)}`);
	return [`${name}:`, ...lines, ""];
}

function renderWorkspace(
	shape: Shape,
	catalog: ReadonlyMap<string, string>,
	allowBuilds: ReadonlyMap<string, boolean>,
): string {
	const packages = shape === "monorepo" ? ["packages:", "  - apps/*", "  - packages/*", ""] : [];
	const text = [
		...packages,
		...yamlSection("allowBuilds", allowBuilds),
		...yamlSection("catalog", catalog),
	];
	return `${text.join("\n").trimEnd()}\n`;
}

function projectManifest(
	spec: ProjectSpec,
	context: PlanContext,
	selection: Selection,
	applied: readonly Application[],
): ProjectManifest {
	const blocks: ProjectManifest["blocks"] = [];
	const packages: ProjectManifest["packages"] = [];
	for (const { unit, root, app, instance } of applied) {
		if (unit.source !== "block") {
			continue;
		}
		if (unit.target === "package") {
			packages.push({ name: instance ?? unit.id, block: unit.id, path: root });
		} else if (app !== null) {
			blocks.push({ id: unit.id, target: "app", app: app.name });
		} else if (selection.sharedBlocks.has(unit.id)) {
			blocks.push({ id: unit.id, target: "project" });
		}
	}
	return {
		schemaVersion: 1,
		name: spec.name,
		shape: spec.shape,
		scope: spec.scope,
		generator: { cli: context.cliVersion },
		apps: spec.apps.map((app) => ({
			name: app.name,
			template: app.template,
			path: appRoot(spec, app),
		})),
		packages,
		blocks,
		ai: null,
	};
}
