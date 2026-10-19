import fp from "fastify-plugin";
import { createMailer, type Mailer } from "../email/mailer.ts";

declare module "fastify" {
	interface FastifyInstance {
		/** Sends transactional email; see src/email/mailer.ts. */
		readonly email: Mailer;
	}
}

/** Shares the mailer with every plugin. */
export const plugin = fp(
	async (app) => {
		app.decorate("email", createMailer(app.env));
	},
	{ name: "email" },
);
