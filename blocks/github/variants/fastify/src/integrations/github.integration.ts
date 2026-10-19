import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, before, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.ts";
import { loadEnv } from "../env/load.ts";
import type { GitHubEvent } from "../plugins/github.ts";
import { type FakeServer, json, startFakeServer } from "../testing/fake-server.ts";
import { GitHubError } from "./github.ts";

// The webhook and the client, against a local fake of the REST API.
describe("github", () => {
	let fake: FakeServer;
	let app: FastifyInstance;
	const received: GitHubEvent[] = [];

	before(async () => {
		fake = await startFakeServer((request, response) => {
			if (request.method === "POST" && request.url === "/repos/acme/app/issues") {
				json(response, 201, { number: 12, html_url: "https://github.com/acme/app/issues/12" });
			} else {
				json(response, 404, { message: "Not Found" });
			}
		});
		app = await buildApp({ env: { ...loadEnv(), GITHUB_API_URL: fake.url } });
		app.github.onEvent("issues", async (event) => {
			received.push(event);
		});
		await app.ready();
	});

	after(async () => {
		await app.close();
		await fake.close();
	});

	const body = JSON.stringify({ action: "opened", issue: { number: 1 } });
	const sign = (text: string, secret = app.env.GITHUB_WEBHOOK_SECRET) =>
		`sha256=${createHmac("sha256", secret).update(text).digest("hex")}`;
	const deliver = (signature: string | undefined, payload = body) =>
		app.inject({
			method: "POST",
			url: "/integrations/github/webhook",
			headers: {
				"content-type": "application/json",
				"x-github-event": "issues",
				"x-github-delivery": "delivery-1",
				...(signature === undefined ? {} : { "x-hub-signature-256": signature }),
			},
			payload,
		});

	it("rejects deliveries without a valid signature", async () => {
		assert.equal((await deliver(undefined)).statusCode, 401);
		assert.equal((await deliver(sign(body, "another-secret"))).statusCode, 401);
		assert.equal((await deliver(sign(body), body.replace("opened", "closed"))).statusCode, 401);
		assert.equal(received.length, 0);
	});

	it("hands signed deliveries to the handlers of their event", async () => {
		const response = await deliver(sign(body));
		assert.equal(response.statusCode, 202);
		assert.deepEqual(received.at(-1), {
			name: "issues",
			id: "delivery-1",
			payload: { action: "opened", issue: { number: 1 } },
		});
	});

	it("keeps other routes on the normal JSON parser", async () => {
		const response = await app.inject({ method: "GET", url: "/health" });
		assert.equal(response.statusCode, 200);
	});

	it("creates issues and reports API errors", async () => {
		const issue = await app.github.createIssue("acme/app", { title: "Bug", labels: ["bug"] });
		assert.deepEqual(issue, { number: 12, url: "https://github.com/acme/app/issues/12" });
		assert.equal(fake.requests.at(-1)?.headers.authorization, `Bearer ${app.env.GITHUB_TOKEN}`);
		await assert.rejects(app.github.request("GET", "repos/acme/missing"), (error: unknown) => {
			assert.ok(error instanceof GitHubError);
			assert.equal(error.status, 404);
			return true;
		});
		await assert.rejects(app.github.createIssue("not a repo", { title: "x" }), GitHubError);
	});
});
