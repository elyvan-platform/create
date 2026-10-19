import { timingSafeEqual } from "node:crypto";
import fp from "fastify-plugin";
import {
	createTelegram,
	type Telegram,
	type TelegramUpdate,
	telegramUpdateSchema,
} from "../integrations/telegram.ts";

export type TelegramUpdateHandler = (update: TelegramUpdate) => Promise<void>;

declare module "fastify" {
	interface FastifyInstance {
		/** The bot: `call`, `sendMessage`, and `onUpdate` to handle webhook updates. */
		readonly telegram: Telegram & { onUpdate(handler: TelegramUpdateHandler): void };
	}
}

function sameSecret(received: string | undefined, expected: string): boolean {
	if (received === undefined) {
		return false;
	}
	const left = Buffer.from(received);
	const right = Buffer.from(expected);
	return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * The bot and its webhook. Telegram sends TELEGRAM_WEBHOOK_SECRET in a header with every update
 * (`pnpm telegram:webhook <public-url>` registers it); anything else gets 401. Accepted updates
 * get 200 even when a handler fails, so Telegram does not resend them; failures are logged.
 */
export const plugin = fp(
	async (app) => {
		const handlers: TelegramUpdateHandler[] = [];
		app.decorate("telegram", {
			...createTelegram(app.env),
			onUpdate: (handler: TelegramUpdateHandler) => {
				handlers.push(handler);
			},
		});

		app.post("/integrations/telegram/webhook", async (request, reply) => {
			const header = request.headers["x-telegram-bot-api-secret-token"];
			if (
				!sameSecret(Array.isArray(header) ? header[0] : header, app.env.TELEGRAM_WEBHOOK_SECRET)
			) {
				return reply.code(401).send({ error: "unauthorized" });
			}
			const update = telegramUpdateSchema.safeParse(request.body);
			if (!update.success) {
				request.log.warn({ issues: update.error.issues }, "ignored a malformed Telegram update");
				return { ok: true };
			}
			for (const handler of handlers) {
				try {
					await handler(update.data);
				} catch (error) {
					request.log.error(
						{ err: error, updateId: update.data.update_id },
						"Telegram handler failed",
					);
				}
			}
			return { ok: true };
		});
	},
	{ name: "telegram" },
);
