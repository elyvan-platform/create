import assert from "node:assert/strict";
import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";
import { proxyAuth } from "./proxy.ts";

// The proxy against a stand-in API: what reaches the API, and what reaches the browser.

type Received = { method: string; url: string; headers: IncomingHttpHeaders; body: string };

describe("auth proxy", () => {
	let received: Received[] = [];
	let apiUrl = "";
	const server = createServer((request, response) => {
		let body = "";
		request.on("data", (chunk) => {
			body += chunk;
		});
		request.on("end", () => {
			received.push({
				method: request.method ?? "",
				url: request.url ?? "",
				headers: request.headers,
				body,
			});
			if (request.url?.startsWith("/api/auth/verify-email") === true) {
				response.writeHead(302, { location: "http://web.test/sign-in?verified=1" }).end();
				return;
			}
			response.setHeader("set-cookie", ["first=1; Path=/; HttpOnly", "second=2; Path=/"]);
			response.writeHead(200, { "content-type": "application/json" });
			response.end(JSON.stringify({ ok: true }));
		});
	});

	before(async () => {
		await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
		apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	});
	after(() => {
		server.close();
	});

	test("forwards the path, query, body and the headers Better Auth checks", async () => {
		received = [];
		const response = await proxyAuth(
			new Request("http://web.test/api/auth/sign-in/email?x=1", {
				method: "POST",
				headers: {
					"content-type": "application/json",
					cookie: "better-auth.session_token=abc",
					origin: "http://web.test",
					"sec-fetch-site": "same-origin",
				},
				body: JSON.stringify({ email: "a@example.com" }),
			}),
			apiUrl,
		);
		assert.equal(response.status, 200);
		assert.deepEqual(await response.json(), { ok: true });
		const [request] = received;
		assert.equal(request?.method, "POST");
		assert.equal(request?.url, "/api/auth/sign-in/email?x=1");
		assert.equal(request?.body, JSON.stringify({ email: "a@example.com" }));
		assert.equal(request?.headers.cookie, "better-auth.session_token=abc");
		assert.equal(request?.headers.origin, "http://web.test");
		assert.equal(request?.headers["sec-fetch-site"], "same-origin");
		assert.notEqual(request?.headers.host, "web.test");
	});

	test("returns every cookie the API sets", async () => {
		const response = await proxyAuth(new Request("http://web.test/api/auth/get-session"), apiUrl);
		assert.deepEqual(response.headers.getSetCookie(), [
			"first=1; Path=/; HttpOnly",
			"second=2; Path=/",
		]);
	});

	test("passes redirects to the browser instead of following them", async () => {
		const response = await proxyAuth(
			new Request("http://web.test/api/auth/verify-email?token=t"),
			apiUrl,
		);
		assert.equal(response.status, 302);
		assert.equal(response.headers.get("location"), "http://web.test/sign-in?verified=1");
	});
});
