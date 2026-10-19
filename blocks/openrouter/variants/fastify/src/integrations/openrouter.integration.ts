import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { z } from "zod";
import { loadEnv } from "../env/load.ts";
import { type FakeServer, json, startFakeServer } from "../testing/fake-server.ts";
import { createOpenRouter, OpenRouterError } from "./openrouter.ts";

// Against a local fake of the OpenRouter API; no key or network needed.
describe("openrouter", () => {
	let fake: FakeServer;
	let answer: { status: number; body: unknown };

	before(async () => {
		fake = await startFakeServer((_request, response) =>
			json(response, answer.status, answer.body),
		);
	});

	after(async () => {
		await fake.close();
	});

	const client = () =>
		createOpenRouter({
			...loadEnv(),
			OPENROUTER_API_URL: fake.url,
			OPENROUTER_MODEL: "test/model",
		});
	const completion = (content: string) => ({
		status: 200,
		body: {
			model: "test/model",
			choices: [{ message: { content } }],
			usage: { prompt_tokens: 3, completion_tokens: 5 },
		},
	});

	it("sends the key, the default model and the messages", async () => {
		answer = completion("Hello!");
		const result = await client().chat([{ role: "user", content: "Hi" }], { maxTokens: 50 });
		assert.deepEqual(result, {
			content: "Hello!",
			model: "test/model",
			usage: { promptTokens: 3, completionTokens: 5 },
		});
		const request = fake.requests.at(-1);
		assert.equal(request?.url, "/chat/completions");
		assert.equal(request?.headers.authorization, `Bearer ${loadEnv().OPENROUTER_API_KEY}`);
		assert.deepEqual(JSON.parse(request?.body ?? "{}"), {
			model: "test/model",
			messages: [{ role: "user", content: "Hi" }],
			max_tokens: 50,
		});
	});

	it("validates JSON answers with a schema", async () => {
		answer = completion('```json\n{ "sentiment": "positive" }\n```');
		const schema = z.object({ sentiment: z.enum(["positive", "negative"]) });
		const { data } = await client().chatJson([{ role: "user", content: "Rate it" }], schema);
		assert.deepEqual(data, { sentiment: "positive" });
		answer = completion('{ "sentiment": "unsure" }');
		await assert.rejects(
			client().chatJson([{ role: "user", content: "Rate it" }], schema),
			OpenRouterError,
		);
	});

	it("throws on errors and on empty answers", async () => {
		answer = { status: 429, body: { error: { message: "rate limited" } } };
		await assert.rejects(client().chat([{ role: "user", content: "Hi" }]), (error: unknown) => {
			assert.ok(error instanceof OpenRouterError);
			assert.equal(error.status, 429);
			return true;
		});
		answer = completion("");
		await assert.rejects(client().chat([{ role: "user", content: "Hi" }]), OpenRouterError);
	});
});
