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

	it("emails a verification link at sign-up and refuses sign-in until it is opened", async () => {
		const email = `verify-${Date.now()}@example.com`;
		const password = "password-to-verify";
		const signUp = await authCall(app, "/sign-up/email", {
			body: { email, password, name: "Unverified" },
		});
		assert.equal(signUp.statusCode, 200);
		assert.equal(signUp.headers["set-auth-token"], undefined, "no session before verification");
		const refused = await authCall(app, "/sign-in/email", { body: { email, password } });
		assert.equal(refused.statusCode, 403);
		assert.equal(refused.json().code, "EMAIL_NOT_VERIFIED");

		const message = await latestEmailTo(app, email);
		assert.equal(message.subject, "Confirm your email address");
		const link = /(https?:\/\/\S+)/.exec(message.text)?.[1];
		assert.ok(link, "the email holds the verification link");
		const url = new URL(link);
		const verify = await app.inject({ method: "GET", url: `${url.pathname}${url.search}` });
		assert.ok(verify.statusCode < 400);

		const signIn = await authCall(app, "/sign-in/email", { body: { email, password } });
		assert.equal(signIn.statusCode, 200);
		const token = signIn.headers["set-auth-token"];
		assert.equal(typeof token, "string");
		const me = await app.inject({ method: "GET", url: "/me", headers: bearer(String(token)) });
		assert.equal(me.statusCode, 200);
	});

	it("lets an unverified address sign in when verification is not required", async () => {
		const optional = await testApp(() => {}, {
			policies: false,
			env: { AUTH_REQUIRE_EMAIL_VERIFICATION: false },
		});
		try {
			const email = `optional-${Date.now()}@example.com`;
			const response = await authCall(optional, "/sign-up/email", {
				body: { email, password: "password-optional", name: "Optional" },
			});
			assert.equal(response.statusCode, 200);
			assert.equal(typeof response.headers["set-auth-token"], "string");
			assert.equal((await latestEmailTo(optional, email)).subject, "Confirm your email address");
		} finally {
			await optional.close();
		}
	});
});
