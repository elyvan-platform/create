import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { loadEnv } from "../src/env/load.ts";

// Applies the migrations `pnpm db:generate` created in drizzle/. Never hand-write migrations.

const folder = new URL("../drizzle/", import.meta.url);

if (existsSync(new URL("meta/_journal.json", folder))) {
	const pool = new pg.Pool({ connectionString: loadEnv().DATABASE_URL });
	try {
		await migrate(drizzle(pool), { migrationsFolder: fileURLToPath(folder) });
		console.log("Migrations applied.");
	} finally {
		await pool.end();
	}
} else {
	console.log(
		"No migrations yet: define tables in src/db/schema/index.ts, then run `pnpm db:generate`.",
	);
}
