import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { asc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { auditEvent } from "../db/schema/audit.ts";
import { signUp, testApp } from "../testing/auth.ts";
import { connected, mcpCall } from "../testing/mcp.ts";

let app: FastifyInstance;
before(async () => {
	app = await testApp();
});
after(async () => {
	await app.close();
});

describe("mcp audit", () => {
	it("records the authorized client and each tool call, without arguments", async () => {
		const account = await signUp(app);
		const { access_token, clientId } = await connected(app, account);
		await mcpCall(app, access_token, "tools/call", { name: "whoami", arguments: {} });
		const events = await app.db
			.select()
			.from(auditEvent)
			.where(eq(auditEvent.actorId, account.id))
			.orderBy(asc(auditEvent.createdAt));
		const authorized = events.find((event) => event.action === "mcp.client_authorized");
		assert.equal(authorized?.entityId, clientId);
		const called = events.find((event) => event.action === "mcp.tool_called");
		assert.equal(called?.entityId, "whoami");
		assert.deepEqual(Object.keys(called?.metadata ?? {}).sort(), [
			"clientId",
			"durationMs",
			"status",
		]);
	});
});
