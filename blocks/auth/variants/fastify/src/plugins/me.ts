import fp from "fastify-plugin";
import { identityOf } from "./auth.ts";

/**
 * `GET /me`: the caller's identity, and `GET /auth/features`: what the configuration offers. Both
 * are for clients deciding what to show, never what is allowed.
 */
export const plugin = fp(
	async (app) => {
		app.get("/me", { preHandler: [app.authenticate] }, async (request) => identityOf(request));
		const plugins = new Set((app.auth.options.plugins ?? []).map((plugin) => plugin.id));
		app.get("/auth/features", async () => ({
			twoFactor: plugins.has("two-factor"),
			tenancy: plugins.has("organization"),
		}));
	},
	{ name: "me", dependencies: ["auth"] },
);
