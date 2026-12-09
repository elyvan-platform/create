import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { z } from "zod";
import { EngineError } from "./errors.js";
import {
	type BlockManifest,
	blockManifestSchema,
	type CiContribution,
	type EnvVar,
	type Service,
	type Shape,
	type TemplateManifest,
	templateManifestSchema,
	type VersionMatrix,
	versionMatrixSchema,
} from "./schema.js";

/** A base layer, shape, app template or block, with its manifest normalised. */
export type Unit = {
	readonly source: "template" | "block";
	readonly id: string;
	readonly kind: TemplateManifest["kind"] | BlockManifest["kind"];
	readonly title: string;
	readonly description: string;
	readonly target: "project" | "app" | "package";
	/** `null` for templates: they apply wherever they are selected. */
	readonly supports: {
		readonly templates: readonly string[];
		readonly shapes: readonly Shape[];
	} | null;
	readonly requires: readonly string[];
	readonly dependencies: readonly string[];
	readonly devDependencies: readonly string[];
	readonly scripts: Readonly<Record<string, string>>;
	readonly defaultScripts: Readonly<Record<string, string>>;
	readonly defaultAppName: string | null;
	/** App templates only: the template this one reuses, or `null`. */
	readonly extends: string | null;
	readonly instrumentationIndex: string | null;
	/** Templates only: engine-owned stylesheet importing the `styles/` folder next to it, or `null`. */
	readonly stylesIndex: string | null;
	/** Templates only: engine-owned module composing the `providers/` folder next to it, or `null`. */
	readonly providersIndex: string | null;
	/** Templates only: prefix of client-inlined variables (`EXPO_PUBLIC_`), or `null`. */
	readonly publicEnvPrefix: string | null;
	readonly env: readonly EnvVar[];
	readonly skills: readonly string[];
	readonly allowBuilds: Readonly<Record<string, boolean>>;
	/** Blocks only: dependencies and scripts added to apps of one template. */
	readonly perTemplate: Readonly<
		Record<
			string,
			{
				readonly dependencies: readonly string[];
				readonly devDependencies: readonly string[];
				readonly scripts: Readonly<Record<string, string>>;
			}
		>
	>;
	/** Blocks only: blocks that cannot share an app with this one. */
	readonly conflicts: readonly string[];
	readonly compose: Readonly<Record<string, Service>>;
	readonly ci: CiContribution;
	/** Scripts run in each app the unit is added to, after installing. */
	readonly afterInstall: readonly string[];
	/** Scripts run once in each app after the services start, before `pnpm dev`. */
	readonly setup: readonly string[];
	/** What each script does, for `docs/development.md`. */
	readonly scriptDescriptions: Readonly<Record<string, string>>;
	/** Blocks with a `with/<block>/` folder: files applied only together with that block. */
	readonly with: readonly string[];
	readonly dir: string;
};

export type Units = {
	readonly base: Unit;
	readonly shapes: ReadonlyMap<string, Unit>;
	readonly apps: ReadonlyMap<string, Unit>;
	readonly blocks: ReadonlyMap<string, Unit>;
};

function readManifest<T>(file: string, schema: z.ZodType<T>): T {
	let json: unknown;
	try {
		json = JSON.parse(readFileSync(file, "utf8"));
	} catch (error) {
		const reason = error instanceof Error ? error.message : String(error);
		throw new EngineError(`Cannot read ${file}: ${reason}`);
	}
	const result = schema.safeParse(json);
	if (!result.success) {
		throw new EngineError(`Invalid ${file}:\n${result.error.issues.map(formatIssue).join("\n")}`);
	}
	return result.data;
}

function formatIssue(issue: z.core.$ZodIssue): string {
	const path = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
	return `  - ${path}${issue.message}`;
}

function subdirectories(dir: string): string[] {
	if (!existsSync(dir)) {
		return [];
	}
	return readdirSync(dir, { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => entry.name)
		.sort();
}

function fromTemplate(dir: string): Unit {
	const file = join(dir, "template.json");
	const manifest = readManifest(file, templateManifestSchema);
	return {
		source: "template",
		id: manifest.id,
		kind: manifest.kind,
		title: manifest.title,
		description: manifest.description,
		target: manifest.target,
		supports: null,
		requires: manifest.requires,
		dependencies: manifest.dependencies,
		devDependencies: manifest.devDependencies,
		scripts: manifest.scripts,
		defaultScripts: manifest.defaultScripts,
		defaultAppName: manifest.defaultAppName ?? null,
		extends: manifest.extends ?? null,
		instrumentationIndex: manifest.instrumentationIndex ?? null,
		stylesIndex: manifest.stylesIndex ?? null,
		providersIndex: manifest.providersIndex ?? null,
		publicEnvPrefix: manifest.publicEnvPrefix ?? null,
		env: manifest.env,
		skills: manifest.skills,
		allowBuilds: manifest.allowBuilds,
		perTemplate: {},
		conflicts: [],
		compose: {},
		ci: { services: {}, env: {}, steps: [] },
		afterInstall: [],
		setup: [],
		scriptDescriptions: {},
		with: [],
		dir,
	};
}

function fromBlock(dir: string): Unit {
	const manifest = readManifest(join(dir, "block.json"), blockManifestSchema);
	return {
		source: "block",
		id: manifest.id,
		kind: manifest.kind,
		title: manifest.title,
		description: manifest.description,
		target: manifest.target,
		supports: manifest.supports,
		requires: manifest.requires,
		dependencies: manifest.dependencies,
		devDependencies: manifest.devDependencies,
		scripts: manifest.scripts,
		defaultScripts: {},
		defaultAppName: null,
		extends: null,
		instrumentationIndex: null,
		stylesIndex: null,
		providersIndex: null,
		publicEnvPrefix: null,
		env: manifest.env,
		skills: manifest.skills,
		allowBuilds: manifest.allowBuilds,
		perTemplate: manifest.perTemplate,
		conflicts: manifest.conflicts,
		compose: manifest.compose,
		ci: manifest.ci,
		afterInstall: manifest.afterInstall,
		setup: manifest.setup,
		scriptDescriptions: manifest.scriptDescriptions,
		with: subdirectories(join(dir, "with")),
		dir,
	};
}

function byId(
	parent: string,
	load: (dir: string) => Unit,
	kind: Unit["kind"] | null,
): Map<string, Unit> {
	const units = new Map<string, Unit>();
	for (const name of subdirectories(parent)) {
		const unit = load(join(parent, name));
		if (unit.id !== name) {
			throw new EngineError(`${join(parent, name)}: id "${unit.id}" must equal the folder name.`);
		}
		if (kind !== null && unit.kind !== kind) {
			throw new EngineError(`${join(parent, name)}: expected kind "${kind}", got "${unit.kind}".`);
		}
		units.set(unit.id, unit);
	}
	return units;
}

/** `template` and the one it extends: where block contributions for it are looked up, in order. */
export function templateChain(units: Units, template: string): string[] {
	const parent = units.apps.get(template)?.extends;
	return parent == null ? [template] : [template, parent];
}

/** The block as applied to an app: its common contributions plus the first overlay in `chain`. */
export function forTemplate(unit: Unit, chain: readonly string[]): Unit {
	const template = chain.find((id) => unit.perTemplate[id] !== undefined);
	const overlay = template === undefined ? undefined : unit.perTemplate[template];
	if (overlay === undefined) {
		return unit;
	}
	return {
		...unit,
		dependencies: [...unit.dependencies, ...overlay.dependencies],
		devDependencies: [...unit.devDependencies, ...overlay.devDependencies],
		scripts: { ...unit.scripts, ...overlay.scripts },
	};
}

/** Script names of a block and of every block it requires, directly or not. */
function requiredScripts(block: Unit, units: Units, seen = new Set<string>()): string[] {
	if (seen.has(block.id)) {
		return [];
	}
	seen.add(block.id);
	return [
		...Object.keys(block.scripts),
		...Object.values(block.perTemplate).flatMap((overlay) => Object.keys(overlay.scripts)),
		...block.requires.flatMap((id) => {
			const required = units.blocks.get(id);
			return required === undefined ? [] : requiredScripts(required, units, seen);
		}),
	];
}

/** Each template that extends another gets the parent's contributions under its own identity. */
function resolveExtends(apps: ReadonlyMap<string, Unit>): Map<string, Unit> {
	return new Map(
		[...apps].map(([id, unit]) => {
			if (unit.extends === null) {
				return [id, unit];
			}
			const parent = apps.get(unit.extends);
			if (parent === undefined || parent.extends !== null) {
				throw new EngineError(
					`${id}: extends "${unit.extends}" must name an app template that extends no other.`,
				);
			}
			const resolved: Unit = {
				...parent,
				id,
				title: unit.title,
				description: unit.description,
				defaultAppName: unit.defaultAppName,
				skills: [...new Set([...parent.skills, ...unit.skills])],
				extends: parent.id,
				dir: unit.dir,
			};
			return [id, resolved];
		}),
	);
}

/** Loads and cross-checks every template and block under `root`. */
export function loadUnits(root: string): Units {
	const base = fromTemplate(join(root, "templates", "base"));
	if (base.kind !== "base") {
		throw new EngineError('templates/base must have kind "base".');
	}
	const units: Units = {
		base,
		shapes: byId(join(root, "templates", "shapes"), fromTemplate, "shape"),
		apps: resolveExtends(byId(join(root, "templates", "apps"), fromTemplate, "app")),
		blocks: byId(join(root, "blocks"), fromBlock, null),
	};
	for (const unit of [
		base,
		...units.shapes.values(),
		...units.apps.values(),
		...units.blocks.values(),
	]) {
		for (const required of unit.requires) {
			if (!units.blocks.has(required)) {
				throw new EngineError(`${unit.id} requires "${required}", which is not a block.`);
			}
		}
		for (const template of unit.supports?.templates ?? []) {
			if (!units.apps.has(template)) {
				throw new EngineError(`${unit.id} supports "${template}", which is not an app template.`);
			}
		}
	}
	for (const block of units.blocks.values()) {
		for (const other of block.conflicts) {
			if (!units.blocks.has(other) || other === block.id) {
				throw new EngineError(`${block.id}: conflicts "${other}" does not name another block.`);
			}
		}
		// The app gets a `workspace:*` dependency on the package (ADR 0030).
		for (const required of block.requires) {
			if (
				block.target === "app" &&
				units.blocks.get(required)?.target === "package" &&
				block.supports?.shapes.includes("single") === true
			) {
				throw new EngineError(
					`${block.id} requires the ${required} package, so it supports monorepos only.`,
				);
			}
		}
		for (const other of block.with) {
			if (!units.blocks.has(other) || other === block.id) {
				throw new EngineError(`${block.id}: with/${other} does not name another block.`);
			}
		}
		const scripts = new Set(requiredScripts(block, units));
		for (const [field, names] of [
			["afterInstall", block.afterInstall],
			["setup", block.setup],
		] as const) {
			for (const script of names) {
				if (!scripts.has(script)) {
					throw new EngineError(
						`${block.id}: ${field} "${script}" is not a script of the block or of a block it requires.`,
					);
				}
			}
		}
	}
	for (const shape of units.shapes.keys()) {
		if (shape !== "single" && shape !== "monorepo") {
			throw new EngineError(`Unknown shape folder templates/shapes/${shape}.`);
		}
	}
	return units;
}

/** Loads `versions/matrix.json` under `root`. */
export function loadVersionMatrix(root: string): VersionMatrix {
	return readManifest(join(root, "versions", "matrix.json"), versionMatrixSchema);
}
