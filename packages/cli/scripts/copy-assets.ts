import { cpSync } from "node:fs";

// Bundles templates/, blocks/ and versions/ into dist/assets, so the published CLI generates
// projects from exactly the assets it was built and validated with.

const root = new URL("../../../", import.meta.url);
const target = new URL("../dist/assets/", import.meta.url);

for (const dir of ["templates", "blocks", "versions"]) {
	cpSync(new URL(`${dir}/`, root), new URL(`${dir}/`, target), { recursive: true });
}
