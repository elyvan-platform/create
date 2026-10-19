import { z } from "zod";
import type { Env } from "../env/index.ts";

// Telegram Bot API (https://core.telegram.org/bots/api). Outbound calls go through `call`; inbound
// updates arrive at POST /integrations/telegram/webhook (src/plugins/telegram.ts), which checks the
// secret token before anything else.

export class TelegramError extends Error {
	readonly status: number | null;

	constructor(message: string, status: number | null = null) {
		super(message);
		this.name = "TelegramError";
		this.status = status;
	}
}

/** The part of an update the app reacts to: a text message in a chat. */
export const telegramUpdateSchema = z.object({
	update_id: z.number(),
	message: z
		.object({
			message_id: z.number(),
			chat: z.object({ id: z.number() }),
			from: z.object({ id: z.number(), username: z.string().optional() }).optional(),
			text: z.string().optional(),
		})
		.optional(),
});
export type TelegramUpdate = z.infer<typeof telegramUpdateSchema>;

export type Telegram = {
	/** Calls a Bot API method and returns its `result`. */
	call<T = unknown>(method: string, parameters?: Record<string, unknown>): Promise<T>;
	sendMessage(chatId: number | string, text: string): Promise<{ readonly messageId: number }>;
};

export function createTelegram(env: Env): Telegram {
	const call = async <T>(method: string, parameters: Record<string, unknown> = {}): Promise<T> => {
		const response = await fetch(`${env.TELEGRAM_API_URL}/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
			method: "POST",
			signal: AbortSignal.timeout(30_000),
			headers: { "content-type": "application/json" },
			body: JSON.stringify(parameters),
		});
		const payload = (await response.json().catch(() => null)) as {
			ok?: boolean;
			result?: T;
			description?: string;
		} | null;
		if (!response.ok || payload?.ok !== true) {
			// Never include the URL: it carries the bot token.
			throw new TelegramError(
				`Telegram ${method} failed (${response.status}): ${payload?.description ?? "no description"}`,
				response.status,
			);
		}
		return payload.result as T;
	};
	return {
		call,
		async sendMessage(chatId, text) {
			const message = await call<{ message_id: number }>("sendMessage", {
				chat_id: chatId,
				text,
				link_preview_options: { is_disabled: true },
			});
			return { messageId: message.message_id };
		},
	};
}
