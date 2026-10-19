import * as Sentry from "@sentry/node";
import { loadEnv } from "../env/load.ts";

// Preloaded through src/instrument.ts (`node --import`), so Sentry instruments Fastify before the
// app imports it. Nothing is sent while SENTRY_DSN is unset.
const env = loadEnv();
if (env.SENTRY_DSN !== undefined) {
	Sentry.init({ dsn: env.SENTRY_DSN, environment: env.SENTRY_ENVIRONMENT });
}
