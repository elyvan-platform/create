import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema/index.ts";

export type Database = NodePgDatabase<typeof schema>;

/** A connection pool and the Drizzle client on top of it; the pool connects on first use. */
export function createDatabase(url: string): { readonly db: Database; readonly pool: pg.Pool } {
	const pool = new pg.Pool({ connectionString: url });
	return { db: drizzle(pool, { schema }), pool };
}
