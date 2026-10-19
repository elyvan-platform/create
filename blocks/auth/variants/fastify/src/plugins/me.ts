import fp from "fastify-plugin";
import { identityOf } from "./auth.ts";

/** `GET /me`: the caller's identity, for clients deciding what to show (never what is allowed). */
export const plugin = fp(
	async (app) => {
		app.get("/me", { preHandler: [app.authenticate] }, async (request) => identityOf(request));
	},
	{ name: "me", dependencies: ["auth"] },
);
