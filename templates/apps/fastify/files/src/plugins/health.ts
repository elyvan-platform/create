import type { FastifyPluginAsync } from "fastify";
import { appVersion } from "../version.ts";

/** Liveness, readiness and version endpoints shared by every service. */
export const plugin: FastifyPluginAsync = async (app) => {
	app.get("/health", async () => ({ status: "ok" }));

	app.get("/ready", async (_request, reply) => {
		const failing: string[] = [];
		for (const { name, check } of app.readinessChecks) {
			try {
				await check();
			} catch (error) {
				app.log.warn({ err: error, check: name }, "readiness check failed");
				failing.push(name);
			}
		}
		if (failing.length > 0) {
			return reply.code(503).send({ status: "unavailable", failing });
		}
		return { status: "ready" };
	});

	app.get("/version", async () => appVersion);
};
