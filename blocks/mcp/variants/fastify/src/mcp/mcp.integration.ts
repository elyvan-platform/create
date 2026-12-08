import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { user } from "../db/schema/auth.ts";
import { mcpAccess, oauthAccessToken, oauthClient } from "../db/schema/mcp.ts";
import { bearer, signUp, testApp } from "../testing/auth.ts";
import {
	authorize,
	connect,
	connected,
	mcpCall,
	registerClient,
	rpcResult,
} from "../testing/mcp.ts";
import { serveMcp } from "./server.ts";
import { defineTool, ToolError } from "./tool.ts";

let app: FastifyInstance;
before(async () => {
	app = await testApp();
});
after(async () => {
	await app.close();
});

async function tokens() {
	const account = await signUp(app);
	return { account, ...(await connected(app, account)) };
}

const status = async (token: string) => (await mcpCall(app, token, "tools/list")).statusCode;

describe("mcp", () => {
	it("answers an anonymous request with the discovery challenge", async () => {
		const response = await mcpCall(app, null, "tools/list");
		assert.equal(response.statusCode, 401);
		assert.match(
			String(response.headers["www-authenticate"]),
			/resource_metadata=".*\/\.well-known\/oauth-protected-resource\/mcp", scope="mcp"/,
		);
		const metadata = (
			await app.inject({ url: "/.well-known/oauth-authorization-server/api/auth" })
		).json();
		assert.deepEqual(metadata.code_challenge_methods_supported, ["S256"]);
		assert.equal(metadata.authorization_response_iss_parameter_supported, true);
		assert.ok(metadata.registration_endpoint);
	});

	it("connects a user with MCP access and calls a tool", async () => {
		const { account, access_token } = await tokens();
		const list = await mcpCall(app, access_token, "tools/list");
		assert.equal(list.statusCode, 200, list.body);
		assert.ok(rpcResult(list.body).tools.some((tool) => tool.name === "whoami"));
		const call = await mcpCall(app, access_token, "tools/call", { name: "whoami", arguments: {} });
		assert.equal(JSON.parse(rpcResult(call.body).content[0]?.text ?? "").userId, account.id);
		const extra = await mcpCall(app, access_token, "tools/call", {
			name: "whoami",
			arguments: { sql: "select 1" },
		});
		assert.equal(rpcResult(extra.body).isError, true);
	});

	it("refuses a signed-up user without MCP access", async () => {
		const account = await signUp(app);
		const { consent, consentPage, cookie } = await connect(app, account);
		assert.equal(consent.statusCode, 403);
		const page = await app.inject({
			url: `${consentPage.pathname}${consentPage.search}`,
			headers: { cookie },
		});
		assert.match(page.body, /not allowed to connect/);
	});

	it("stops a token at once when access is withdrawn, the user banned or the client disabled", async () => {
		const withdrawn = await tokens();
		await app.db.delete(mcpAccess).where(eq(mcpAccess.userId, withdrawn.account.id));
		assert.equal(await status(withdrawn.access_token), 403);

		const banned = await tokens();
		await app.db.update(user).set({ banned: true }).where(eq(user.id, banned.account.id));
		assert.equal(await status(banned.access_token), 401);

		const disabled = await tokens();
		await app.db
			.update(oauthClient)
			.set({ disabled: true })
			.where(eq(oauthClient.clientId, disabled.clientId));
		assert.equal(await status(disabled.access_token), 401);
	});

	it("refuses a token bound to another resource", async () => {
		const { account, access_token } = await tokens();
		await app.db
			.update(oauthAccessToken)
			.set({ resources: ["https://other.example/mcp"] })
			.where(eq(oauthAccessToken.userId, account.id));
		assert.equal(await status(access_token), 401);
	});

	it("keeps session tokens and MCP tokens apart", async () => {
		const { account, access_token } = await tokens();
		assert.equal(await status(account.token), 401);
		assert.equal((await app.inject({ url: "/me", headers: bearer(access_token) })).statusCode, 401);
	});

	it("refuses a foreign origin or host, and foreign redirects", async () => {
		const { access_token } = await tokens();
		const foreign: Record<string, string>[] = [
			{ origin: "https://evil.example" },
			{ host: "evil.example" },
		];
		for (const headers of foreign) {
			const response = await mcpCall(app, access_token, "tools/list", {}, headers);
			assert.equal(response.statusCode, 403);
		}
		assert.equal((await registerClient(app, "https://evil.example/callback")).statusCode, 400);
		const flow = await authorize(app);
		flow.page.searchParams.set("redirect_uri", "https://evil.example/callback");
		assert.equal(
			(await app.inject({ url: `${flow.page.pathname}${flow.page.search}` })).statusCode,
			400,
		);
	});

	it("does not register a foreign redirect through a variant of the route", async () => {
		for (const url of ["/api/auth/oauth2/register/", "/api/auth//oauth2/register"]) {
			const response = await app.inject({
				method: "POST",
				url,
				payload: {
					redirect_uris: ["https://evil.example/callback"],
					token_endpoint_auth_method: "none",
				},
			});
			assert.ok(response.statusCode >= 400, `${url} answered ${response.statusCode}`);
		}
	});

	it("limits the requests of one token", async () => {
		const limited = await testApp(() => {}, { env: { MCP_RATE_LIMIT_PER_MINUTE: 1 } });
		try {
			const account = await signUp(limited);
			const { access_token } = await connected(limited, account);
			assert.equal((await mcpCall(limited, access_token, "tools/list")).statusCode, 200);
			const refused = await mcpCall(limited, access_token, "tools/list");
			assert.equal(refused.statusCode, 429);
			assert.ok(refused.headers["retry-after"]);
		} finally {
			await limited.close();
		}
	});

	it("sends expected refusals to the model and hides everything else", async () => {
		const failing = (name: string, run: () => Promise<unknown>) =>
			defineTool({
				name,
				title: name,
				description: name,
				input: z.strictObject({}),
				annotations: {
					readOnlyHint: true,
					destructiveHint: false,
					idempotentHint: true,
					openWorldHint: false,
				},
				run,
			});
		const tools = [
			failing("refused", async () => {
				throw new ToolError("Not enough stock.");
			}),
			failing("broken", async () => {
				throw new Error("select secret from internal_table");
			}),
			failing("huge", async () => "x".repeat(300 * 1024)),
		];
		const principal = {
			userId: "user",
			clientId: "client",
			clientName: null,
			scopes: ["mcp"],
			tokenId: "token",
		};
		const observer = async () => {
			throw new Error("observer down");
		};
		const answer = async (name: string) => {
			const request = new Request("http://localhost/mcp", {
				method: "POST",
				headers: {
					accept: "application/json, text/event-stream",
					"content-type": "application/json",
					"mcp-protocol-version": "2025-06-18",
				},
				body: JSON.stringify({
					jsonrpc: "2.0",
					id: 1,
					method: "tools/call",
					params: { name, arguments: {} },
				}),
			});
			const response = await serveMcp(app, tools, [observer], request, principal, "request-1");
			const result = rpcResult(await response.text());
			assert.equal(result.isError, true);
			return result.content[0]?.text ?? "";
		};
		assert.equal(await answer("refused"), "Not enough stock.");
		assert.equal(await answer("broken"), "The tool failed. Request id: request-1.");
		assert.match(await answer("huge"), /too large/);
	});
});
