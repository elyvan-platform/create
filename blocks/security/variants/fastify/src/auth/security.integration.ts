import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { authCall, bearer, promote, signIn, signUp, testApp } from "../testing/auth.ts";
import { enrol, totp } from "../testing/security.ts";
import { STEP_UP_MAX_FAILURES } from "./step-up.ts";

describe("security", () => {
	let app: FastifyInstance;

	before(async () => {
		app = await testApp((routes) => {
			routes.post(
				"/test/sensitive",
				{
					preHandler: [routes.authenticate, routes.requireSuperuser, routes.requireStepUp(120)],
				},
				async () => ({ ok: true }),
			);
			routes.post(
				"/test/expired",
				{ preHandler: [routes.authenticate, routes.requireStepUp(0)] },
				async () => ({ ok: true }),
			);
		});
	});

	after(async () => {
		await app.close();
	});

	const me = (token: string) => app.inject({ method: "GET", url: "/me", headers: bearer(token) });
	const sensitive = (token: string) =>
		app.inject({ method: "POST", url: "/test/sensitive", headers: bearer(token) });
	const stepUp = (token: string, body: Record<string, string>) =>
		app.inject({ method: "POST", url: "/step-up", headers: bearer(token), payload: body });

	it("tells clients that two-factor authentication is available", async () => {
		const response = await app.inject({ method: "GET", url: "/auth/features" });
		assert.equal(response.json().twoFactor, true);
	});

	it("leaves users without a second factor alone", async () => {
		const account = await signUp(app);
		assert.equal((await me(account.token)).statusCode, 200);
	});

	it("lets a superuser without a second factor do nothing but enrol", async () => {
		const account = await signUp(app);
		await promote(app, account);
		const response = await me(account.token);
		assert.equal(response.statusCode, 403);
		assert.deepEqual(response.json(), { error: "mfa_enrollment_required" });
		const admin = await authCall(app, "/admin/list-users", { token: account.token });
		assert.equal(admin.statusCode, 403);
		const enrolled = await enrol(app, account);
		assert.equal((await me(enrolled.token)).statusCode, 200);
		const adminAfter = await authCall(app, "/admin/list-users", { token: enrolled.token });
		assert.equal(adminAfter.statusCode, 200);
	});

	it("issues no session for a password alone once a second factor is enrolled", async () => {
		const account = await enrol(app, await signUp(app));
		const response = await authCall(app, "/sign-in/email", {
			body: { email: account.email, password: account.password },
		});
		assert.equal(response.statusCode, 200);
		assert.equal(response.json().twoFactorRedirect, true);
		const pending = response.headers["set-auth-token"];
		if (typeof pending === "string") {
			assert.equal((await me(pending)).statusCode, 401);
		}
		assert.equal(await signIn(app, account), null);
	});

	it("completes the sign-in with the second factor", async () => {
		const account = await enrol(app, await signUp(app));
		const response = await authCall(app, "/sign-in/email", {
			body: { email: account.email, password: account.password },
		});
		const cookies = [response.headers["set-cookie"] ?? []].flat();
		const cookie = cookies.map((value) => value.split(";")[0]).join("; ");
		const verify = await app.inject({
			method: "POST",
			url: "/api/auth/two-factor/verify-totp",
			headers: { origin: app.env.AUTH_BASE_URL, cookie },
			payload: { code: totp(account.secret) },
		});
		assert.equal(verify.statusCode, 200);
		const token = verify.headers["set-auth-token"];
		assert.equal(typeof token, "string");
		assert.equal((await me(String(token))).statusCode, 200);
	});

	it("completes a native client's sign-in with the pending cookie in a header", async () => {
		const account = await enrol(app, await signUp(app));
		// As a native app sends it: no Origin, no cookies.
		const response = await app.inject({
			method: "POST",
			url: "/api/auth/sign-in/email",
			payload: { email: account.email, password: account.password },
		});
		assert.equal(response.json().twoFactorRedirect, true);
		const pending = [response.headers["set-cookie"] ?? []]
			.flat()
			.map((value) => value.split(";")[0] ?? "")
			.find((value) => value.includes(".two_factor="));
		assert.ok(pending !== undefined);
		const verify = await app.inject({
			method: "POST",
			url: "/api/auth/two-factor/verify-totp",
			headers: { "x-two-factor-cookie": pending, cookie: "better-auth.session_token=kept" },
			payload: { code: totp(account.secret) },
		});
		assert.equal(verify.statusCode, 200);
		assert.equal((await me(String(verify.headers["set-auth-token"]))).statusCode, 200);
	});

	it("ignores a malformed pending cookie header", async () => {
		const account = await enrol(app, await signUp(app));
		const verify = await app.inject({
			method: "POST",
			url: "/api/auth/two-factor/verify-totp",
			headers: { "x-two-factor-cookie": "better-auth.session_token=forged" },
			payload: { code: totp(account.secret) },
		});
		assert.notEqual(verify.statusCode, 200);
	});

	it("does not trust devices", async () => {
		const account = await enrol(app, await signUp(app));
		const response = await authCall(app, "/two-factor/verify-totp", {
			body: { code: totp(account.secret), trustDevice: true },
			token: account.token,
		});
		assert.equal(response.statusCode, 400);
	});

	it("checks authorization before step-up", async () => {
		const account = await enrol(app, await signUp(app));
		const response = await sensitive(account.token);
		assert.equal(response.statusCode, 403);
		assert.deepEqual(response.json(), { error: "forbidden" });
	});

	it("requires a step-up for sensitive actions and accepts a current code", async () => {
		const account = await signUp(app);
		await promote(app, account);
		const enrolled = await enrol(app, account);
		const before = await sensitive(enrolled.token);
		assert.equal(before.statusCode, 403);
		assert.deepEqual(before.json(), { error: "step_up_required" });
		const verify = await stepUp(enrolled.token, { code: totp(enrolled.secret) });
		assert.equal(verify.statusCode, 200);
		assert.equal((await sensitive(enrolled.token)).statusCode, 200);
	});

	it("accepts a backup code for a step-up", async () => {
		const account = await enrol(app, await signUp(app));
		const backupCode = account.backupCodes[0] ?? "";
		assert.equal((await stepUp(account.token, { backupCode })).statusCode, 200);
		assert.equal((await stepUp(account.token, { backupCode })).statusCode, 401);
	});

	it("binds a step-up to its session", async () => {
		const account = await signUp(app);
		await promote(app, account);
		const enrolled = await enrol(app, account);
		assert.equal((await stepUp(enrolled.token, { code: totp(enrolled.secret) })).statusCode, 200);
		const second = await authCall(app, "/sign-in/email", {
			body: { email: enrolled.email, password: enrolled.password },
		});
		const cookie = [second.headers["set-cookie"] ?? []]
			.flat()
			.map((value) => value.split(";")[0])
			.join("; ");
		const verify = await app.inject({
			method: "POST",
			url: "/api/auth/two-factor/verify-totp",
			headers: { origin: app.env.AUTH_BASE_URL, cookie },
			payload: { code: totp(enrolled.secret) },
		});
		const other = String(verify.headers["set-auth-token"]);
		assert.equal((await sensitive(other)).statusCode, 403);
	});

	it("enforces each action's maximum age", async () => {
		const account = await enrol(app, await signUp(app));
		assert.equal((await stepUp(account.token, { code: totp(account.secret) })).statusCode, 200);
		const response = await app.inject({
			method: "POST",
			url: "/test/expired",
			headers: bearer(account.token),
		});
		assert.equal(response.statusCode, 403);
	});

	it("rejects wrong codes and revokes the session after repeated failures", async () => {
		const account = await enrol(app, await signUp(app));
		for (let attempt = 1; attempt < STEP_UP_MAX_FAILURES; attempt += 1) {
			const response = await stepUp(account.token, { code: "000000" });
			assert.equal(response.statusCode, 401);
			assert.deepEqual(response.json(), { error: "mfa_code_invalid" });
		}
		const last = await stepUp(account.token, { code: "000000" });
		assert.deepEqual(last.json(), { error: "session_revoked" });
		assert.equal((await me(account.token)).statusCode, 401);
	});

	it("refuses a step-up without an enrolled second factor", async () => {
		const account = await signUp(app);
		const response = await stepUp(account.token, { code: "123456" });
		assert.equal(response.statusCode, 400);
	});

	it("requires a step-up to turn the second factor off", async () => {
		const account = await enrol(app, await signUp(app));
		const body = { password: account.password };
		const before = await authCall(app, "/two-factor/disable", { body, token: account.token });
		assert.equal(before.statusCode, 403);
		assert.equal((await stepUp(account.token, { code: totp(account.secret) })).statusCode, 200);
		const afterStepUp = await authCall(app, "/two-factor/disable", { body, token: account.token });
		assert.equal(afterStepUp.statusCode, 200);
	});
});
