import { createMailer } from "../../email/mailer.ts";
import type { AuthFeature } from "../feature.ts";

// Auth emails (password reset, email verification and, with tenancy, invitations) go through the
// `email` block's mailer.

export const feature: AuthFeature = {
	emailSender: (env) => {
		const mailer = createMailer(env);
		return (message) => mailer.send(message);
	},
};
