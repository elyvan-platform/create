import { defineMiddleware } from "astro:middleware";
import { loadEnv } from "./env/load.ts";

// `.env` reaches import.meta.env under `astro dev` and process.env under `pnpm start`
// (node --env-file-if-exists); runtime values win. Validated once, when the server loads.
const fromVite = Object.fromEntries(
	Object.entries(import.meta.env).filter(
		(entry): entry is [string, string] => typeof entry[1] === "string",
	),
);
loadEnv({ ...fromVite, ...process.env });

export const onRequest = defineMiddleware((_context, next) => next());
