import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { mcpAccess } from "../db/schema/mcp.ts";
import { mcpResource } from "../mcp/config.ts";
import type { TestUser } from "./auth.ts";

// Helpers for the MCP integration tests: the browser and client sides of the OAuth flow.

export const redirectUri = "https://claude.ai/api/mcp/auth_callback";

export async function grantMcp(app: FastifyInstance, userId: string): Promise<void> {
	await app.db.insert(mcpAccess).values({ userId }).onConflictDoNothing();
}

export async function registerClient(app: FastifyInstance, redirect = redirectUri) {
	return app.inject({
		method: "POST",
		url: "/api/auth/oauth2/register",
		payload: {
			client_name: "Test client",
			redirect_uris: [redirect],
			token_endpoint_auth_method: "none",
			grant_types: ["authorization_code", "refresh_token"],
		},
	});
}

/** Starts an authorization as a client would; returns the sign-in page URL and the code exchange. */
export async function authorize(app: FastifyInstance) {
	const registration = await registerClient(app);
	if (registration.statusCode !== 201) throw new Error(`Registration failed: ${registration.body}`);
	const clientId = registration.json<{ client_id: string }>().client_id;
	const verifier = randomBytes(32).toString("base64url");
	const resource = mcpResource(app.env);
	const query = new URLSearchParams({
		response_type: "code",
		client_id: clientId,
		redirect_uri: redirectUri,
		code_challenge: createHash("sha256").update(verifier).digest("base64url"),
		code_challenge_method: "S256",
		scope: "mcp offline_access",
		resource,
		state: "state-1",
	});
	const response = await app.inject({
		url: `/api/auth/oauth2/authorize?${query}`,
		headers: { accept: "text/html" },
	});
	if (response.statusCode !== 302)
		throw new Error(`Authorize failed (${response.statusCode}): ${response.body}`);
	const page = new URL(response.headers.location ?? "", app.env.AUTH_BASE_URL);
	return {
		clientId,
		page,
		redeem: (code: string) =>
			app.inject({
				method: "POST",
				url: "/api/auth/oauth2/token",
				headers: { "content-type": "application/x-www-form-urlencoded" },
				payload: new URLSearchParams({
					grant_type: "authorization_code",
					client_id: clientId,
					code,
					redirect_uri: redirectUri,
					code_verifier: verifier,
					resource,
				}).toString(),
			}),
	};
}

/** A call from the sign-in or consent page script (same origin, JSON, the browser's cookies). */
export function pageCall(app: FastifyInstance, path: string, body: unknown, cookie = "") {
	return app.inject({
		method: "POST",
		url: `/api/auth${path}`,
		headers: {
			origin: new URL(app.env.AUTH_BASE_URL).origin,
			accept: "application/json",
			"sec-fetch-mode": "cors",
			...(cookie === "" ? {} : { cookie }),
		},
		payload: body as Record<string, unknown>,
	});
}

export function cookiesOf(response: { headers: Record<string, unknown> }): string {
	const raw = response.headers["set-cookie"];
	const list = Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
	return list.map((cookie: string) => cookie.split(";")[0]).join("; ");
}

/** A JSON-RPC request to /mcp, as a stateless 2025-era client sends it. */
export function mcpCall(
	app: FastifyInstance,
	token: string | null,
	method: string,
	params: unknown = {},
	headers: Record<string, string> = {},
) {
	return app.inject({
		method: "POST",
		url: "/mcp",
		headers: {
			host: new URL(app.env.AUTH_BASE_URL).host,
			accept: "application/json, text/event-stream",
			"content-type": "application/json",
			"mcp-protocol-version": "2025-06-18",
			...(token === null ? {} : { authorization: `Bearer ${token}` }),
			...headers,
		},
		payload: { jsonrpc: "2.0", id: 1, method, params },
	});
}

export type RpcResult = {
	readonly isError?: boolean;
	readonly content: readonly { readonly text: string }[];
	readonly tools: readonly { readonly name: string }[];
};

/** The JSON-RPC result of an /mcp answer (plain JSON or one SSE message). */
export function rpcResult(body: string): RpcResult {
	const json = body.startsWith("event:")
		? (body
				.split("\n")
				.find((line) => line.startsWith("data: "))
				?.slice(6) ?? "")
		: body;
	return (JSON.parse(json) as { result: RpcResult }).result;
}

/** Signs in through the pages and answers the consent. */
export async function connect(app: FastifyInstance, account: TestUser) {
	const flow = await authorize(app);
	const signIn = await pageCall(app, "/sign-in/email", {
		email: account.email,
		password: account.password,
		oauth_query: flow.page.searchParams.toString(),
	});
	assert.equal(signIn.statusCode, 200, signIn.body);
	const consentPage = new URL(signIn.json<{ url: string }>().url, app.env.AUTH_BASE_URL);
	const cookie = cookiesOf(signIn);
	const consent = await pageCall(
		app,
		"/oauth2/consent",
		{ accept: true, oauth_query: consentPage.searchParams.toString() },
		cookie,
	);
	return { flow, consentPage, cookie, consent };
}

/** The tokens of a user with MCP access who connected a client. */
export async function connected(app: FastifyInstance, account: TestUser) {
	await grantMcp(app, account.id);
	const { flow, consent } = await connect(app, account);
	assert.equal(consent.statusCode, 200, consent.body);
	const callback = new URL(consent.json<{ url: string }>().url);
	assert.equal(callback.searchParams.get("iss"), new URL("/api/auth", app.env.AUTH_BASE_URL).href);
	const tokens = await flow.redeem(callback.searchParams.get("code") ?? "");
	assert.equal(tokens.statusCode, 200, tokens.body);
	return {
		...tokens.json<{ access_token: string; refresh_token: string }>(),
		clientId: flow.clientId,
	};
}
