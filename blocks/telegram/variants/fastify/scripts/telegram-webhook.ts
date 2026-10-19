import { loadEnv } from "../src/env/load.ts";
import { createTelegram } from "../src/integrations/telegram.ts";

// Points the bot's webhook at this API: `pnpm telegram:webhook https://api.example.com`. Telegram
// then sends updates to /integrations/telegram/webhook with TELEGRAM_WEBHOOK_SECRET.

const base = process.argv[2];
if (base === undefined || !URL.canParse(base) || !base.startsWith("https://")) {
	console.error("Usage: pnpm telegram:webhook <public https URL of this API>");
	process.exit(1);
}
const env = loadEnv();
await createTelegram(env).call("setWebhook", {
	url: new URL("/integrations/telegram/webhook", base).href,
	secret_token: env.TELEGRAM_WEBHOOK_SECRET,
	allowed_updates: ["message"],
});
console.log("Webhook registered.");
