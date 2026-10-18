import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ApiError, createApiClient } from "./index.ts";

function stub(response: Response | Error) {
	const calls: { url: string; init: RequestInit | undefined }[] = [];
	const fetchStub: typeof fetch = async (input, init) => {
		calls.push({ url: String(input), init });
		if (response instanceof Error) {
			throw response;
		}
		return response;
	};
	return { calls, fetchStub };
}

function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json" },
	});
}

describe("createApiClient", () => {
	it("builds the URL, sends JSON and a request id, and parses the body", async () => {
		const { calls, fetchStub } = stub(json({ id: 1 }));
		const client = createApiClient({ baseUrl: "https://api.test/", fetch: fetchStub });
		const result = await client.request("/items", {
			method: "POST",
			query: { page: 2, q: undefined },
			body: { a: 1 },
		});
		assert.deepEqual(result, { id: 1 });
		assert.equal(calls[0]?.url, "https://api.test/items?page=2");
		const headers = new Headers(calls[0]?.init?.headers);
		assert.equal(headers.get("content-type"), "application/json");
		assert.match(headers.get("x-request-id") ?? "", /^req_/);
		assert.equal(calls[0]?.init?.body, '{"a":1}');
	});

	it("throws an http error with the status and body", async () => {
		const { fetchStub } = stub(json({ error: "missing" }, 404));
		const client = createApiClient({ baseUrl: "https://api.test", fetch: fetchStub });
		await assert.rejects(client.request("/items/9"), (error: unknown) => {
			assert.ok(error instanceof ApiError);
			assert.equal(error.kind, "http");
			assert.equal(error.status, 404);
			assert.deepEqual(error.body, { error: "missing" });
			assert.equal(error.isAuthError, false);
			return true;
		});
	});

	it("throws a network error when no response arrives", async () => {
		const { fetchStub } = stub(new TypeError("fetch failed"));
		const client = createApiClient({ baseUrl: "https://api.test", fetch: fetchStub });
		await assert.rejects(
			client.request("/"),
			(error: unknown) => error instanceof ApiError && error.kind === "network",
		);
	});

	it("throws a parse error when validation fails", async () => {
		const { fetchStub } = stub(json({ id: "x" }));
		const client = createApiClient({ baseUrl: "https://api.test", fetch: fetchStub });
		const parse = (data: unknown): number => {
			if (typeof data !== "number") {
				throw new Error("not a number");
			}
			return data;
		};
		await assert.rejects(
			client.request("/", { parse }),
			(error: unknown) => error instanceof ApiError && error.kind === "parse",
		);
	});
});
