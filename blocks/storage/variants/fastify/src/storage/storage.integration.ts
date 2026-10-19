import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.ts";
import { loadEnv } from "../env/load.ts";

// Against the S3 service from S3_ENDPOINT (RustFS in development; `pnpm storage:setup` first).
describe("storage", () => {
	let app: FastifyInstance;

	before(async () => {
		app = await buildApp({ env: loadEnv() });
		await app.ready();
	});

	after(async () => {
		await app.close();
	});

	const key = () => `tests/${randomUUID()}.txt`;

	it("stores, reads and deletes an object", async () => {
		const name = key();
		await app.storage.put(name, "hello storage", "text/plain");
		const stored = await app.storage.get(name);
		assert.equal(new TextDecoder().decode(stored?.body), "hello storage");
		assert.equal(stored?.contentType, "text/plain");
		await app.storage.delete(name);
		assert.equal(await app.storage.get(name), null);
	});

	it("answers null for a missing object", async () => {
		assert.equal(await app.storage.get(key()), null);
	});

	it("accepts uploads and serves downloads through signed URLs", async () => {
		const name = key();
		const upload = await app.storage.signedUploadUrl(name, "text/plain", 60);
		const put = await fetch(upload, {
			method: "PUT",
			headers: { "content-type": "text/plain" },
			body: "uploaded directly",
		});
		assert.equal(put.status, 200);
		const download = await fetch(await app.storage.signedDownloadUrl(name, 60));
		assert.equal(download.status, 200);
		assert.equal(await download.text(), "uploaded directly");
		await app.storage.delete(name);
	});

	it("refuses a tampered signed URL", async () => {
		const name = key();
		await app.storage.put(name, "secret", "text/plain");
		const url = new URL(await app.storage.signedDownloadUrl(name, 60));
		url.pathname = url.pathname.replace(name, key());
		const response = await fetch(url);
		assert.equal(response.status, 403);
		await app.storage.delete(name);
	});

	it("is ready while the bucket is reachable", async () => {
		const response = await app.inject({ method: "GET", url: "/ready" });
		assert.equal(response.statusCode, 200);
	});
});
