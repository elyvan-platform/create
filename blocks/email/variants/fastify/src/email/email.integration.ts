import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.ts";
import { loadEnv } from "../env/load.ts";
import { latestEmailTo } from "../testing/mailpit.ts";

// Sends through SMTP to Mailpit and reads the message back from its API (`docker compose up -d`).
describe("email", () => {
	let app: FastifyInstance;

	before(async () => {
		app = await buildApp({ env: loadEnv() });
		await app.ready();
	});

	after(async () => {
		await app.close();
	});

	it("delivers a message to the development inbox", async () => {
		assert.equal(app.env.EMAIL_TRANSPORT, "smtp", "the integration test needs the smtp transport");
		const to = `recipient-${randomUUID()}@example.com`;
		const sent = await app.email.send({
			to,
			subject: "Integration test",
			text: "Hello from the integration test.",
		});
		assert.ok(sent.id.length > 0);
		const received = await latestEmailTo(app, to);
		assert.equal(received.subject, "Integration test");
		assert.match(received.text, /Hello from the integration test/);
	});

	it("rejects a message the server refuses", async () => {
		await assert.rejects(
			app.email.send({ to: "not an address", subject: "Invalid", text: "Never delivered." }),
		);
	});
});
