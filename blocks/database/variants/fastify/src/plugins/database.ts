import fp from "fastify-plugin";
import { createDatabase, type Database } from "../db/client.ts";

declare module "fastify" {
	interface FastifyInstance {
		/** Drizzle client; see src/db/schema.ts. */
		readonly db: Database;
	}
}

/** Shares the database with every plugin, gates `/ready` on it and closes the pool on shutdown. */
export const plugin = fp(
	async (app) => {
		const { db, pool } = createDatabase(app.env.DATABASE_URL);
		app.decorate("db", db);
		app.readinessChecks.push({
			name: "database",
			check: async () => {
				await pool.query("select 1");
			},
		});
		app.addHook("onClose", async () => {
			await pool.end();
		});
	},
	{ name: "database" },
);
