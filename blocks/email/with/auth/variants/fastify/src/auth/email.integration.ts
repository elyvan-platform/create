import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { authCall, bearer, signUp, testApp } from "../testing/auth.ts";
import { latestEmailTo } from "../testing/mailpit.ts";

// Auth emails through the development inbox (Mailpit).
describe("auth emails", () => {
	let app: FastifyInstance;

	before(async () => {
		app = await testApp(() => {}, { policies: false });
	});

	after(async () => {
		await app.close();
	});

	it("refuses a reset link to an untrusted site", async () => {
		const account = await signUp(app);
		const request = await authCall(app, "/request-password-reset", {
			body: { email: account.email, redirectTo: "https://attacker.example/reset" },
		});
		assert.equal(request.statusCode, 403);
	});

	it("resets a password through the emailed link", async () => {
		const account = await signUp(app);
		const request = await authCall(app, "/request-password-reset", {
			body: { email: account.email, redirectTo: `${app.env.AUTH_BASE_URL}/reset-password` },
		});
		assert.equal(request.statusCode, 200);
		const email = await latestEmailTo(app, account.email);
		assert.equal(email.subject, "Reset your password");
		const token = /reset-password\/([^?\s]+)/.exec(email.text)?.[1];
		assert.ok(token, "the email holds the reset link");
		const reset = await authCall(app, "/reset-password", {
			body: { token, newPassword: "a-brand-new-password" },
		});
		assert.equal(reset.statusCode, 200);
		const signIn = await authCall(app, "/sign-in/email", {
			body: { email: account.email, password: "a-brand-new-password" },
		});
		assert.equal(signIn.statusCode, 200);
		const old = await authCall(app, "/sign-in/email", {
			body: { email: account.email, password: account.password },
		});
		assert.equal(old.statusCode, 401);
	});

	it("verifies an email address through the emailed link", async () => {
		const account = await signUp(app);
		const send = await authCall(app, "/send-verification-email", {
			body: { email: account.email },
			token: account.token,
		});
		assert.equal(send.statusCode, 200);
		const email = await latestEmailTo(app, account.email);
		assert.equal(email.subject, "Confirm your email address");
		const link = /(https?:\/\/\S+)/.exec(email.text)?.[1];
		assert.ok(link, "the email holds the verification link");
		const url = new URL(link);
		const verify = await app.inject({ method: "GET", url: `${url.pathname}${url.search}` });
		assert.ok(verify.statusCode < 400);
		const me = await authCall(app, "/get-session", { token: account.token });
		assert.equal(me.json().user.emailVerified, true);
		assert.equal(
			(await app.inject({ method: "GET", url: "/me", headers: bearer(account.token) })).statusCode,
			200,
		);
	});
});
