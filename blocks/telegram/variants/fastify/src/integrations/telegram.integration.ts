import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.ts";
import { loadEnv } from "../env/load.ts";
import { type FakeServer, json, startFakeServer } from "../testing/fake-server.ts";
import type { TelegramUpdate } from "./telegram.ts";

// The webhook and the client, against a local fake of the Bot API.
describe("telegram", () => {
	let fake: FakeServer;
	let app: FastifyInstance;
	const received: TelegramUpdate[] = [];

	before(async () => {
		fake = await startFakeServer((request, response) => {
			if (request.url.endsWith("/sendMessage")) {
				json(response, 200, { ok: true, result: { message_id: 42 } });
			} else {
				json(response, 400, { ok: false, description: "Bad Request: unknown method" });
			}
		});
		app = await buildApp({ env: { ...loadEnv(), TELEGRAM_API_URL: fake.url } });
		app.telegram.onUpdate(async (update) => {
			received.push(update);
		});
		await app.ready();
	});

	after(async () => {
		await app.close();
		await fake.close();
	});

	const update = { update_id: 1, message: { message_id: 7, chat: { id: 99 }, text: "hello" } };
	const deliver = (secret: string | undefined, payload: unknown = update) =>
		app.inject({
			method: "POST",
			url: "/integrations/telegram/webhook",
			headers: secret === undefined ? {} : { "x-telegram-bot-api-secret-token": secret },
			payload: payload as Record<string, unknown>,
		});

	it("rejects updates without the right secret", async () => {
		assert.equal((await deliver(undefined)).statusCode, 401);
		assert.equal((await deliver("wrong-secret")).statusCode, 401);
		assert.equal(received.length, 0);
	});

	it("hands accepted updates to the handlers", async () => {
		const response = await deliver(app.env.TELEGRAM_WEBHOOK_SECRET);
		assert.equal(response.statusCode, 200);
		assert.equal(received.at(-1)?.message?.text, "hello");
	});

	it("acknowledges malformed updates without handling them", async () => {
		const before = received.length;
		const response = await deliver(app.env.TELEGRAM_WEBHOOK_SECRET, { nonsense: true });
		assert.equal(response.statusCode, 200);
		assert.equal(received.length, before);
	});

	it("sends messages and reports API errors without the token", async () => {
		assert.deepEqual(await app.telegram.sendMessage(99, "hi"), { messageId: 42 });
		const sent = JSON.parse(fake.requests.at(-1)?.body ?? "{}");
		assert.equal(sent.chat_id, 99);
		await assert.rejects(app.telegram.call("nope"), (error: unknown) => {
			assert.ok(error instanceof Error);
			assert.doesNotMatch(error.message, new RegExp(app.env.TELEGRAM_BOT_TOKEN));
			return true;
		});
	});
});
