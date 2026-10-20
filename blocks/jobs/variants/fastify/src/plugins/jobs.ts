import { readdir } from "node:fs/promises";
import fp from "fastify-plugin";
import type { JobDefinition } from "../jobs/define.ts";
import { createJobs, type Jobs } from "../jobs/jobs.ts";

declare module "fastify" {
	interface FastifyInstance {
		/** Background jobs; definitions in src/jobs/handlers/. */
		readonly jobs: Jobs;
	}
}

const handlersDir = new URL("../jobs/handlers/", import.meta.url);
// One dot only: skips `*.test.ts`, `*.integration.ts` and `*.d.ts`.
const handlerFile = /^[^.]+\.(ts|js)$/;

function isJobModule(value: unknown): value is { readonly job: JobDefinition } {
	return (
		typeof value === "object" &&
		value !== null &&
		"job" in value &&
		typeof value.job === "object" &&
		value.job !== null &&
		"handler" in value.job
	);
}

async function handlerFiles(): Promise<string[]> {
	try {
		return (await readdir(handlersDir)).filter((file) => handlerFile.test(file)).sort();
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") {
			return [];
		}
		throw error;
	}
}

/** Starts pg-boss, registers every job in src/jobs/handlers/ and stops gracefully on shutdown. */
export const plugin = fp(
	async (app) => {
		const jobs = await createJobs(app);
		app.decorate("jobs", jobs);
		app.addHook("onClose", async () => {
			await jobs.stop();
		});
		// Once every plugin is registered, so handlers can use what later plugins decorate.
		app.addHook("onReady", async () => {
			for (const file of await handlerFiles()) {
				const module: unknown = await import(new URL(file, handlersDir).href);
				if (!isJobModule(module)) {
					throw new Error(`src/jobs/handlers/${file} must export a job named "job".`);
				}
				await jobs.register(module.job);
			}
		});
	},
	{ name: "jobs", dependencies: ["database"] },
);
