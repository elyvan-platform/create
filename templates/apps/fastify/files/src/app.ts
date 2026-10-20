import { randomUUID } from "node:crypto";
import { readdir } from "node:fs/promises";
import {
	type FastifyInstance,
	type FastifyPluginAsync,
	type FastifyServerOptions,
	fastify,
} from "fastify";
import type { Env } from "./env/index.ts";

/** A dependency `/ready` waits for; `check` rejects while the dependency is unavailable. */
export type ReadinessCheck = {
	readonly name: string;
	readonly check: () => Promise<void>;
};

declare module "fastify" {
	interface FastifyInstance {
		/** The validated environment (`src/env/`), for plugins. */
		readonly env: Env;
		readinessChecks: ReadinessCheck[];
	}
}

export type BuildOptions = {
	readonly env: Env;
	readonly server?: FastifyServerOptions;
};

type PluginModule = { readonly plugin: FastifyPluginAsync };

/** What `fastify-plugin` attaches to a plugin: its name and the plugins it needs first. */
type PluginMeta = { readonly name?: string; readonly dependencies?: readonly string[] };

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

function pluginMeta(plugin: FastifyPluginAsync): PluginMeta {
	const meta: unknown = Reflect.get(plugin, Symbol.for("plugin-meta"));
	return typeof meta === "object" && meta !== null ? meta : {};
}

/** File name order, except that a plugin comes after the plugins its `dependencies` name. */
function registrationOrder(plugins: readonly FastifyPluginAsync[]): FastifyPluginAsync[] {
	const byName = new Map<string, FastifyPluginAsync>();
	for (const plugin of plugins) {
		const { name } = pluginMeta(plugin);
		if (name !== undefined) {
			byName.set(name, plugin);
		}
	}
	const order: FastifyPluginAsync[] = [];
	const visiting = new Set<FastifyPluginAsync>();
	const visit = (plugin: FastifyPluginAsync): void => {
		if (order.includes(plugin) || visiting.has(plugin)) {
			return;
		}
		visiting.add(plugin);
		for (const dependency of pluginMeta(plugin).dependencies ?? []) {
			const required = byName.get(dependency);
			if (required !== undefined) {
				visit(required);
			}
		}
		order.push(plugin);
	};
	for (const plugin of plugins) {
		visit(plugin);
	}
	return order;
}

/** A caller's `x-request-id` is kept when it is a plain token; anything else gets a new id. */
const requestIdPattern = /^[\w.:-]{1,128}$/;

/** Builds the app and registers every module in `src/plugins/` (see `registrationOrder`). */
export async function buildApp({ env, server = {} }: BuildOptions): Promise<FastifyInstance> {
	const options: FastifyServerOptions = {
		// Behind N proxies (a load balancer, Railway's edge), the client IP is N hops back in
		// X-Forwarded-For; with 0 the header is ignored, as anyone can send it.
		trustProxy: (_address, hop) => hop < env.TRUST_PROXY_HOPS,
		requestIdHeader: false,
		requestIdLogLabel: "requestId",
		genReqId: (request) => {
			const id = request.headers["x-request-id"];
			return typeof id === "string" && requestIdPattern.test(id) ? id : randomUUID();
		},
		...server,
	};
	const app = fastify(options);
	app.decorate("env", env);
	// Every response names its request id, so a client error can be found in the logs.
	app.addHook("onSend", async (request, reply) => {
		reply.header("x-request-id", request.id);
	});
	app.decorate("readinessChecks", []);
	const files = (await readdir(pluginsDir)).filter((file) => pluginFile.test(file)).sort();
	const plugins: FastifyPluginAsync[] = [];
	for (const file of files) {
		const module: unknown = await import(new URL(file, pluginsDir).href);
		if (!isPluginModule(module)) {
			throw new Error(`src/plugins/${file} must export a Fastify plugin named "plugin".`);
		}
		plugins.push(module.plugin);
	}
	for (const plugin of registrationOrder(plugins)) {
		await app.register(plugin);
	}
	return app;
}
