import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { AuthError, createAuthSession, type TokenStorage } from "./session.ts";

// The session against a scripted API: which requests it sends and how it reads the answers.

type Call = { url: string; init: RequestInit };

const identity = {
	userId: "u1",
	email: "ada@example.com",
	name: "Ada",
	platformRole: "user",
	twoFactorEnabled: false,
	sessionId: "s1",
	activeOrganizationId: null,
};

function memoryStorage(initial: string | null = null): TokenStorage & { token: string | null } {
	const storage = {
		token: initial,
		get: async () => storage.token,
		set: async (token: string) => {
			storage.token = token;
		},
		delete: async () => {
			storage.token = null;
		},
	};
	return storage;
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json", ...headers },
	});
}

/** A fetch answering by path; records every call. */
function api(routes: Record<string, (init: RequestInit) => Response>) {
	const calls: Call[] = [];
	const fetch = (async (input: string | URL | Request, init: RequestInit = {}) => {
		const url = String(input);
		calls.push({ url, init });
		const route = routes[new URL(url).pathname];
		if (route === undefined) {
			return json(404, { error: "not_found" });
		}
		return route(init);
	}) as typeof globalThis.fetch;
	return { calls, fetch };
}

function header(call: Call | undefined, name: string): string | undefined {
	return (call?.init.headers as Record<string, string> | undefined)?.[name];
}

describe("auth session", () => {
	test("signs in with the bearer token and keeps it", async () => {
		const storage = memoryStorage();
		const { calls, fetch } = api({
			"/api/auth/sign-in/email": () =>
				json(200, { redirect: false, token: "raw" }, { "set-auth-token": "signed.token" }),
			"/me": () => json(200, identity),
		});
		const session = createAuthSession({ baseUrl: "http://api.test", storage, fetch });
		await session.signIn("ada@example.com", "secret-password");
		assert.equal(storage.token, "signed.token");
		assert.deepEqual(session.getState(), { status: "signed-in", identity });
		assert.equal(calls[0]?.init.credentials, "omit");
		assert.equal(header(calls[0], "authorization"), undefined);
		assert.equal(header(calls[1], "authorization"), "Bearer signed.token");
		assert.deepEqual(await session.authHeaders(), { authorization: "Bearer signed.token" });
	});

	test("reports the API's refusal with its code", async () => {
		const { fetch } = api({
			"/api/auth/sign-in/email": () =>
				json(401, { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" }),
		});
		const session = createAuthSession({
			baseUrl: "http://api.test",
			storage: memoryStorage(),
			fetch,
		});
		await assert.rejects(session.signIn("ada@example.com", "wrong"), {
			name: "AuthError",
			code: "INVALID_EMAIL_OR_PASSWORD",
			status: 401,
			message: "Invalid email or password",
		});
	});

	test("completes a sign-in with a second factor, sending the pending cookie back", async () => {
		const { calls, fetch } = api({
			"/api/auth/sign-in/email": () =>
				json(
					200,
					{ twoFactorRedirect: true },
					{
						"set-cookie":
							"better-auth.two_factor=pending.sig; Max-Age=600; Path=/; HttpOnly, other=1; Path=/",
					},
				),
			"/api/auth/two-factor/verify-totp": () =>
				json(200, { token: "raw" }, { "set-auth-token": "signed.token" }),
			"/me": () => json(200, identity),
		});
		const storage = memoryStorage();
		const session = createAuthSession({ baseUrl: "http://api.test", storage, fetch });
		assert.equal(await session.signIn("ada@example.com", "secret-password"), "two-factor");
		assert.equal(storage.token, null);
		await session.verifySecondFactor("123456", "totp");
		assert.equal(header(calls[1], "x-two-factor-cookie"), "better-auth.two_factor=pending.sig");
		assert.equal(storage.token, "signed.token");
		assert.deepEqual(session.getState(), { status: "signed-in", identity });
	});

	test("forgets an abandoned second factor when another account signs in", async () => {
		let firstSignIn = true;
		const { fetch } = api({
			"/api/auth/sign-in/email": () => {
				if (firstSignIn) {
					firstSignIn = false;
					return json(
						200,
						{ twoFactorRedirect: true },
						{ "set-cookie": "better-auth.two_factor=account-a; Path=/; HttpOnly" },
					);
				}
				return json(200, { token: "raw" }, { "set-auth-token": "account-b.token" });
			},
			"/me": () => json(200, identity),
		});
		const storage = memoryStorage();
		const session = createAuthSession({ baseUrl: "http://api.test", storage, fetch });
		assert.equal(await session.signIn("a@example.com", "password-a"), "two-factor");
		assert.equal(await session.signIn("b@example.com", "password-b"), "signed-in");
		await assert.rejects(session.verifySecondFactor("123456", "totp"), {
			code: "NO_PENDING_SIGN_IN",
		});
		assert.equal(storage.token, "account-b.token");
	});

	test("asks for the password again without a pending sign-in", async () => {
		const session = createAuthSession({
			baseUrl: "http://api.test",
			storage: memoryStorage(),
			fetch: api({}).fetch,
		});
		await assert.rejects(session.verifySecondFactor("123456", "totp"), {
			code: "NO_PENDING_SIGN_IN",
		});
	});

	test("asks for email verification when sign-up starts no session", async () => {
		const { fetch } = api({
			"/api/auth/sign-up/email": () => json(200, { token: null, user: { id: "u1" } }),
		});
		const session = createAuthSession({
			baseUrl: "http://api.test",
			storage: memoryStorage(),
			fetch,
		});
		assert.equal(await session.signUp("Ada", "ada@example.com", "secret-password"), "verify-email");
	});

	test("restores a stored session, and forgets one the API refuses", async () => {
		const valid = createAuthSession({
			baseUrl: "http://api.test",
			storage: memoryStorage("signed.token"),
			fetch: api({ "/me": () => json(200, identity) }).fetch,
		});
		await valid.restore();
		assert.deepEqual(valid.getState(), { status: "signed-in", identity });

		const storage = memoryStorage("revoked.token");
		const revoked = createAuthSession({
			baseUrl: "http://api.test",
			storage,
			fetch: api({ "/me": () => json(401, { error: "unauthorized" }) }).fetch,
		});
		await revoked.restore();
		assert.deepEqual(revoked.getState(), { status: "signed-out" });
		assert.equal(storage.token, null);
	});

	test("keeps the token and shows an error when the API cannot be reached", async () => {
		const storage = memoryStorage("signed.token");
		const session = createAuthSession({
			baseUrl: "http://api.test",
			storage,
			fetch: (async () => {
				throw new TypeError("Network request failed");
			}) as typeof fetch,
		});
		await session.restore();
		const state = session.getState();
		assert.equal(state.status, "error");
		assert.ok(state.status === "error" && state.error instanceof AuthError);
		assert.equal(state.status === "error" && state.error.code, "NETWORK_ERROR");
		assert.equal(storage.token, "signed.token");
	});

	test("signs out on the API before forgetting the token", async () => {
		const storage = memoryStorage("signed.token");
		const { calls, fetch } = api({ "/api/auth/sign-out": () => json(200, { success: true }) });
		const session = createAuthSession({ baseUrl: "http://api.test", storage, fetch });
		await session.signOut();
		assert.equal(header(calls[0], "authorization"), "Bearer signed.token");
		assert.equal(storage.token, null);
		assert.deepEqual(session.getState(), { status: "signed-out" });

		const failing = memoryStorage("signed.token");
		const down = createAuthSession({
			baseUrl: "http://api.test",
			storage: failing,
			fetch: api({ "/api/auth/sign-out": () => json(500, {}) }).fetch,
		});
		await assert.rejects(down.signOut(), { status: 500 });
		assert.equal(failing.token, "signed.token");
	});
});
