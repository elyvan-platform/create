import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.ts";
import { user } from "../db/schema/auth.ts";
import type { Env } from "../env/index.ts";
import { loadEnv } from "../env/load.ts";

// Helpers for the integration tests (`pnpm test:integration`); they need the database from
// DATABASE_URL with every migration applied (`pnpm db:migrate`).

export type TestUser = {
	readonly id: string;
	readonly email: string;
	readonly password: string;
	/** Session token, sent as `Authorization: Bearer`. */
	readonly token: string;
};

/**
 * The app with extra routes registered by `routes` (e.g. guarded routes under test). With
 * `policies: false` the policies other layers add (e.g. mandatory MFA) are removed, to test one
 * layer on its own. `env` overrides variables of the environment.
 */
export async function testApp(
	routes: (app: FastifyInstance) => void = () => {},
	{ policies = true, env = {} }: { readonly policies?: boolean; readonly env?: Partial<Env> } = {},
): Promise<FastifyInstance> {
	const app = await buildApp({ env: { ...loadEnv(), ...env } });
	routes(app);
	await app.ready();
	if (!policies) {
		app.authPolicies.length = 0;
		app.authRouteGuards.length = 0;
	}
	return app;
}

/** Headers of an authenticated request. */
export function bearer(token: string): Record<string, string> {
	return { authorization: `Bearer ${token}` };
}

/** Calls a Better Auth route the way a non-browser client does. */
export async function authCall(
	app: FastifyInstance,
	path: string,
	{ body, token }: { readonly body?: unknown; readonly token?: string } = {},
) {
	return app.inject({
		method: body === undefined ? "GET" : "POST",
		url: `/api/auth${path}`,
		headers: {
			origin: app.env.AUTH_BASE_URL,
			...(token === undefined ? {} : bearer(token)),
		},
		...(body === undefined ? {} : { payload: body as Record<string, unknown> }),
	});
}

/**
 * Signs up a new user with a unique email and returns their session. When sign-in needs a
 * verified address (the `email` block), the address is marked verified first.
 */
export async function signUp(app: FastifyInstance): Promise<TestUser> {
	const email = `user-${randomUUID()}@example.com`;
	const password = `password-${randomUUID()}`;
	const response = await authCall(app, "/sign-up/email", {
		body: { email, password, name: "Test User" },
	});
	if (response.statusCode !== 200) {
		throw new Error(`Sign-up failed (${response.statusCode}): ${response.body}`);
	}
	const { user: created } = response.json<{ user: { id: string } }>();
	let token = response.headers["set-auth-token"];
	if (typeof token !== "string") {
		await app.db.update(user).set({ emailVerified: true }).where(eq(user.id, created.id));
		token = (await signIn(app, { id: created.id, email, password, token: "" })) ?? undefined;
	}
	if (typeof token !== "string") {
		throw new Error("Sign-up returned no session.");
	}
	return { id: created.id, email, password, token };
}

/** Signs in again and returns the new session token (`null` when a second factor is pending). */
export async function signIn(app: FastifyInstance, account: TestUser): Promise<string | null> {
	const response = await authCall(app, "/sign-in/email", {
		body: { email: account.email, password: account.password },
	});
	if (response.statusCode !== 200) {
		throw new Error(`Sign-in failed (${response.statusCode}): ${response.body}`);
	}
	if (response.json<{ twoFactorRedirect?: boolean }>().twoFactorRedirect === true) {
		return null;
	}
	const token = response.headers["set-auth-token"];
	return typeof token === "string" ? token : null;
}

/** Makes a user a superuser, as `pnpm auth:promote` does. */
export async function promote(app: FastifyInstance, account: TestUser): Promise<void> {
	await app.db.update(user).set({ role: "superuser" }).where(eq(user.id, account.id));
}
