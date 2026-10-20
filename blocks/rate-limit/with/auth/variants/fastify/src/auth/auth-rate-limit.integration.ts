import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { signUp, testApp } from "../testing/auth.ts";

// The per-account limit on sign-in: 10 attempts per 15 minutes for an email from one IP.

describe("auth rate limit", () => {
	let app: FastifyInstance;

	before(async () => {
		app = await testApp(() => {}, { policies: false, env: { RATE_LIMIT_MAX: 1000 } });
	});

	after(async () => {
		await app.close();
	});

	const attempt = (email: string, remoteAddress = "198.51.100.10") =>
		app.inject({
			method: "POST",
			url: "/api/auth/sign-in/email",
			headers: { origin: app.env.AUTH_BASE_URL },
			payload: { email, password: "wrong-password" },
			remoteAddress,
		});

	it("refuses an account's sign-in after 10 attempts from one IP", async () => {
		const account = await signUp(app);
		for (let index = 0; index < 10; index += 1) {
			assert.equal((await attempt(account.email)).statusCode, 401);
		}
		const refused = await attempt(account.email.toUpperCase());
		assert.equal(refused.statusCode, 429);
		assert.deepEqual(refused.json(), { error: "rate_limited" });
	});

	it("does not lock the account from another IP or limit other accounts", async () => {
		const account = await signUp(app);
		for (let index = 0; index < 10; index += 1) {
			await attempt(account.email);
		}
		assert.equal((await attempt(account.email, "198.51.100.11")).statusCode, 401);
		const other = await signUp(app);
		assert.equal((await attempt(other.email)).statusCode, 401);
	});
});
