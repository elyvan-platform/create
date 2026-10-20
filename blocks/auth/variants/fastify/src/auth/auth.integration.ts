import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { identityOf } from "../plugins/auth.ts";
import { authCall, bearer, promote, signIn, signUp, testApp } from "../testing/auth.ts";

// The auth layer on its own: policies of later layers (e.g. MFA for superusers) are off here and
// tested with those layers.
describe("auth", () => {
	let app: FastifyInstance;

	before(async () => {
		app = await testApp(
			(routes) => {
				routes.get("/test/private", { preHandler: [routes.authenticate] }, async (request) => ({
					userId: identityOf(request).userId,
				}));
				routes.get(
					"/test/superuser",
					{ preHandler: [routes.authenticate, routes.requireSuperuser] },
					async () => ({ ok: true }),
				);
			},
			{ policies: false },
		);
	});

	after(async () => {
		await app.close();
	});

	it("rejects requests without a session", async () => {
		const response = await app.inject({ method: "GET", url: "/test/private" });
		assert.equal(response.statusCode, 401);
		assert.deepEqual(response.json(), { error: "unauthorized" });
	});

	it("rejects an invalid token", async () => {
		const response = await app.inject({
			method: "GET",
			url: "/test/private",
			headers: bearer("not-a-session"),
		});
		assert.equal(response.statusCode, 401);
	});

	it("accepts the session of a signed-up user", async () => {
		const account = await signUp(app);
		const response = await app.inject({
			method: "GET",
			url: "/test/private",
			headers: bearer(account.token),
		});
		assert.equal(response.statusCode, 200);
		assert.deepEqual(response.json(), { userId: account.id });
	});

	it("answers /me with the identity, as a user by default", async () => {
		const account = await signUp(app);
		const response = await app.inject({
			method: "GET",
			url: "/me",
			headers: bearer(account.token),
		});
		assert.equal(response.statusCode, 200);
		assert.equal(response.json().email, account.email);
		assert.equal(response.json().platformRole, "user");
	});

	it("accepts the session cookie of web clients and refuses foreign origins", async () => {
		const account = await signUp(app);
		const signInResponse = await authCall(app, "/sign-in/email", {
			body: { email: account.email, password: account.password },
		});
		const cookie = [signInResponse.headers["set-cookie"] ?? []]
			.flat()
			.map((value) => value.split(";")[0])
			.join("; ");
		const me = await app.inject({ method: "GET", url: "/me", headers: { cookie } });
		assert.equal(me.statusCode, 200);
		const foreign = await app.inject({
			method: "POST",
			url: "/api/auth/sign-out",
			headers: { cookie, origin: "https://attacker.example" },
			payload: {},
		});
		assert.equal(foreign.statusCode, 403);
		assert.equal(
			(await app.inject({ method: "GET", url: "/me", headers: { cookie } })).statusCode,
			200,
		);
	});

	it("ignores the cookies of a bearer request, which native HTTP stacks may keep", async () => {
		const account = await signUp(app);
		const response = await app.inject({
			method: "POST",
			url: "/api/auth/sign-out",
			headers: { ...bearer(account.token), cookie: "better-auth.session_token=kept-by-the-device" },
			payload: {},
		});
		assert.equal(response.statusCode, 200);
		const me = await app.inject({ method: "GET", url: "/me", headers: bearer(account.token) });
		assert.equal(me.statusCode, 401);
	});

	it("lets a native client sign in again despite a cookie its HTTP stack kept", async () => {
		const account = await signUp(app);
		const response = await app.inject({
			method: "POST",
			url: "/api/auth/sign-in/email",
			headers: { cookie: "better-auth.session_token=expired-but-kept" },
			payload: { email: account.email, password: account.password },
		});
		assert.equal(response.statusCode, 200);
		assert.equal(typeof response.headers["set-auth-token"], "string");
	});

	it("tells clients which features the configuration offers", async () => {
		const response = await app.inject({ method: "GET", url: "/auth/features" });
		assert.equal(response.statusCode, 200);
		assert.equal(typeof response.json().twoFactor, "boolean");
	});

	it("rejects a wrong password", async () => {
		const account = await signUp(app);
		const response = await authCall(app, "/sign-in/email", {
			body: { email: account.email, password: "wrong-password" },
		});
		assert.equal(response.statusCode, 401);
	});

	it("revokes a session immediately on sign-out", async () => {
		const account = await signUp(app);
		const signOut = await authCall(app, "/sign-out", { body: {}, token: account.token });
		assert.equal(signOut.statusCode, 200);
		const response = await app.inject({
			method: "GET",
			url: "/test/private",
			headers: bearer(account.token),
		});
		assert.equal(response.statusCode, 401);
	});

	it("revokes every session of a user", async () => {
		const account = await signUp(app);
		const other = await signIn(app, account);
		assert.ok(other);
		const revoke = await authCall(app, "/revoke-sessions", { body: {}, token: account.token });
		assert.equal(revoke.statusCode, 200);
		for (const token of [account.token, other]) {
			const response = await app.inject({ method: "GET", url: "/me", headers: bearer(token) });
			assert.equal(response.statusCode, 401);
		}
	});

	it("keeps superuser routes from users", async () => {
		const account = await signUp(app);
		const response = await app.inject({
			method: "GET",
			url: "/test/superuser",
			headers: bearer(account.token),
		});
		assert.equal(response.statusCode, 403);
		assert.deepEqual(response.json(), { error: "forbidden" });
	});

	it("lets superusers through superuser routes", async () => {
		const account = await signUp(app);
		await promote(app, account);
		const response = await app.inject({
			method: "GET",
			url: "/test/superuser",
			headers: bearer(account.token),
		});
		assert.equal(response.statusCode, 200);
	});

	it("lets only superusers use the admin API", async () => {
		const target = await signUp(app);
		const account = await signUp(app);
		const body = { userId: target.id };
		const asUser = await authCall(app, "/admin/revoke-user-sessions", {
			body,
			token: account.token,
		});
		assert.equal(asUser.statusCode, 403);
		await promote(app, account);
		const asSuperuser = await authCall(app, "/admin/revoke-user-sessions", {
			body,
			token: account.token,
		});
		assert.equal(asSuperuser.statusCode, 200);
		const revoked = await app.inject({ method: "GET", url: "/me", headers: bearer(target.token) });
		assert.equal(revoked.statusCode, 401);
	});

	it("does not offer impersonation", async () => {
		const target = await signUp(app);
		const account = await signUp(app);
		await promote(app, account);
		const response = await authCall(app, "/admin/impersonate-user", {
			body: { userId: target.id },
			token: account.token,
		});
		assert.equal(response.statusCode, 404);
	});

	it("does not let a client choose its role at sign-up", async () => {
		const response = await authCall(app, "/sign-up/email", {
			body: {
				email: `forged-${Date.now()}@example.com`,
				password: "password-forged-role",
				name: "Forged",
				role: "superuser",
			},
		});
		assert.equal(response.statusCode, 400);
		assert.equal(response.json().code, "FIELD_NOT_ALLOWED");
	});
});
