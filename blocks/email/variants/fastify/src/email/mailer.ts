import nodemailer from "nodemailer";
import { Resend } from "resend";
import type { Env } from "../env/index.ts";

// Transactional email. Production sends through Resend (EMAIL_TRANSPORT=resend); development and
// tests send over SMTP to Mailpit (`docker compose up -d`, inbox at MAILPIT_URL). Sending fails
// loudly: a message that could not be handed over is an error, never a silent success.

export type EmailMessage = {
	readonly to: string | readonly string[];
	readonly subject: string;
	readonly text: string;
	readonly html?: string;
	readonly replyTo?: string;
};

export type Mailer = {
	/** Hands the message to the provider; resolves with the provider's message id. */
	send(message: EmailMessage): Promise<{ readonly id: string }>;
};

export function createMailer(env: Env): Mailer {
	if (env.EMAIL_TRANSPORT === "resend") {
		if (env.RESEND_API_KEY === undefined) {
			throw new Error("RESEND_API_KEY is required when EMAIL_TRANSPORT is resend.");
		}
		const resend = new Resend(env.RESEND_API_KEY);
		return {
			async send(message) {
				const { data, error } = await resend.emails.send({
					from: env.EMAIL_FROM,
					to: [message.to].flat(),
					subject: message.subject,
					text: message.text,
					...(message.html === undefined ? {} : { html: message.html }),
					...(message.replyTo === undefined ? {} : { replyTo: message.replyTo }),
				});
				if (error !== null || data === null) {
					throw new Error(`Resend rejected the email: ${error?.message ?? "no response"}`);
				}
				return { id: data.id };
			},
		};
	}
	const transport = nodemailer.createTransport(env.SMTP_URL);
	return {
		async send(message) {
			const info = await transport.sendMail({
				from: env.EMAIL_FROM,
				to: [message.to].flat(),
				subject: message.subject,
				text: message.text,
				...(message.html === undefined ? {} : { html: message.html }),
				...(message.replyTo === undefined ? {} : { replyTo: message.replyTo }),
			});
			return { id: info.messageId };
		},
	};
}
