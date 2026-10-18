import { assetsRoot } from "./assets.js";
import { loadUnits, type Unit } from "./engine/units.js";

export type CatalogEntry = {
	readonly id: string;
	readonly title: string;
	readonly description: string;
};

export type Catalog = {
	readonly templates: readonly CatalogEntry[];
	readonly blocks: readonly CatalogEntry[];
};

function entry(unit: Unit): CatalogEntry {
	return { id: unit.id, title: unit.title, description: unit.description };
}

/** App templates and blocks shipped with this CLI, read from the bundled manifests. */
export function loadCatalog(root: string = assetsRoot()): Catalog {
	const units = loadUnits(root);
	return {
		templates: [...units.apps.values()].map(entry),
		blocks: [...units.blocks.values()].map(entry),
	};
}
