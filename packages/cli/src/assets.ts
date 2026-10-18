import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * Directory holding `templates/`, `blocks/` and `versions/`: `dist/assets` in the published
 * package (see `scripts/copy-assets.ts`), the repository root when running from `src/`.
 */
export function assetsRoot(): string {
	const bundled = fileURLToPath(new URL("./assets/", import.meta.url));
	return existsSync(bundled) ? bundled : fileURLToPath(new URL("../../../", import.meta.url));
}
