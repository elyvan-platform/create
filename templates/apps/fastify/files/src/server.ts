import { buildApp } from "./app.ts";
import { loadEnv } from "./env/load.ts";

const env = loadEnv();
const app = await buildApp({ env, server: { logger: { level: env.LOG_LEVEL } } });

for (const signal of ["SIGINT", "SIGTERM"] as const) {
	process.once(signal, () => {
		app.log.info({ signal }, "shutting down");
		app.close().then(
			() => process.exit(0),
			(error: unknown) => {
				app.log.error({ err: error }, "shutdown failed");
				process.exit(1);
			},
		);
	});
}

await app.listen({ port: env.PORT, host: env.HOST });
