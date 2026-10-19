import fp from "fastify-plugin";
import { createOpenRouter, type OpenRouter } from "../integrations/openrouter.ts";

declare module "fastify" {
	interface FastifyInstance {
		/** LLM chat completions; see src/integrations/openrouter.ts. */
		readonly openrouter: OpenRouter;
	}
}

export const plugin = fp(
	async (app) => {
		app.decorate("openrouter", createOpenRouter(app.env));
	},
	{ name: "openrouter" },
);
