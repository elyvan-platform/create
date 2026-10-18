export type CatalogEntry = {
	readonly id: string;
	readonly title: string;
	readonly description: string;
};

export type Catalog = {
	readonly templates: readonly CatalogEntry[];
	readonly blocks: readonly CatalogEntry[];
};

/**
 * Templates and blocks shipped with this CLI. Empty until the engine and the first templates land
 * (Phase 1a); then it is read from the bundled `templates/` and `blocks/` manifests.
 */
export function loadCatalog(): Catalog {
	return { templates: [], blocks: [] };
}
