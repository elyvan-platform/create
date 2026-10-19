import fp from "fastify-plugin";
import { createStorage, type Storage } from "../storage/storage.ts";

declare module "fastify" {
	interface FastifyInstance {
		/** S3-compatible object storage; see src/storage/storage.ts. */
		readonly storage: Storage;
	}
}

/** Shares the storage client with every plugin and gates `/ready` on the bucket. */
export const plugin = fp(
	async (app) => {
		const storage = createStorage(app.env);
		app.decorate("storage", storage);
		app.readinessChecks.push({ name: "storage", check: () => storage.check() });
		app.addHook("onClose", async () => {
			storage.close();
		});
	},
	{ name: "storage" },
);
