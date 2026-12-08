import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { promote, signUp, testApp } from "../testing/auth.ts";
import { authorize, connected, cookiesOf, grantMcp, mcpCall, pageCall } from "../testing/mcp.ts";
import { enrol, totp } from "../testing/security.ts";

let app: FastifyInstance;
before(async () => {
	app = await testApp();
});
after(async () => {
	await app.close();
});

describe("mcp with a second factor", () => {
	it("asks for the code before consent", async () => {
		const account = await enrol(app, await signUp(app));
		await grantMcp(app, account.id);
		const flow = await authorize(app);
		const oauth_query = flow.page.searchParams.toString();
		const signIn = await pageCall(app, "/sign-in/email", {
			email: account.email,
			password: account.password,
			oauth_query,
		});
		assert.equal(signIn.json<{ twoFactorRedirect: boolean }>().twoFactorRedirect, true);
		const verify = await pageCall(
			app,
			"/two-factor/verify-totp",
			{ code: totp(account.secret), oauth_query },
			cookiesOf(signIn),
		);
		assert.equal(verify.statusCode, 200, verify.body);
		assert.equal(
			new URL(verify.json<{ url: string }>().url, app.env.AUTH_BASE_URL).pathname,
			"/mcp/oauth/consent",
		);
	});

	it("refuses a superuser who has not enrolled", async () => {
		const account = await signUp(app);
		const { access_token } = await connected(app, account);
		await promote(app, account);
		assert.equal((await mcpCall(app, access_token, "tools/list")).statusCode, 403);
	});
});
