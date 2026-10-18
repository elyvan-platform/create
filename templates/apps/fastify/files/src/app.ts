import { readdir } from "node:fs/promises";
import {
	type FastifyInstance,
	type FastifyPluginAsync,
	type FastifyServerOptions,
	fastify,
} from "fastify";

/** A dependency `/ready` waits for; `check` rejects while the dependency is unavailable. */
export type ReadinessCheck = {
	readonly name: string;
	readonly check: () => Promise<void>;
};

declare module "fastify" {
	interface FastifyInstance {
		readinessChecks: ReadinessCheck[];
	}
}

type PluginModule = { readonly plugin: FastifyPluginAsync };

const pluginsDir = new URL("./plugins/", import.meta.url);
// One dot only: skips `*.test.ts` and `*.d.ts`.
const pluginFile = /^[^.]+\.(ts|js)$/;

function isPluginModule(value: unknown): value is PluginModule {
	return (
		typeof value === "object" &&
		value !== null &&
		"plugin" in value &&
		typeof value.plugin === "function"
	);
}

/** Builds the app and registers every module in `src/plugins/`, in file name order. */
export async function buildApp(options: FastifyServerOptions = {}): Promise<FastifyInstance> {
	const app = fastify(options);
	app.decorate("readinessChecks", []);
	const files = (await readdir(pluginsDir)).filter((file) => pluginFile.test(file)).sort();
	for (const file of files) {
		const module: unknown = await import(new URL(file, pluginsDir).href);
		if (!isPluginModule(module)) {
			throw new Error(`src/plugins/${file} must export a Fastify plugin named "plugin".`);
		}
		await app.register(module.plugin);
	}
	return app;
}
