import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { auditEvent } from "../db/schema/audit.ts";
import { authCall, bearer, promote, signUp, testApp } from "../testing/auth.ts";

// Better Auth actions recorded by src/plugins/audit-auth.ts.

describe("auth events", () => {
	let app: FastifyInstance;

	before(async () => {
		app = await testApp(() => {}, { policies: false });
	});

	after(async () => {
		await app.close();
	});

	const latest = async (action: string, entityId: string | null) => {
		const rows = await app.db
			.select()
			.from(auditEvent)
			.where(
				entityId === null
					? eq(auditEvent.action, action)
					: and(eq(auditEvent.action, action), eq(auditEvent.entityId, entityId)),
			)
			.orderBy(desc(auditEvent.createdAt))
			.limit(1);
		return rows[0];
	};

	it("records a sign-in by its user, and a failed one without the email", async () => {
		const account = await signUp(app);
		const signIn = await authCall(app, "/sign-in/email", {
			body: { email: account.email, password: account.password },
		});
		assert.equal(signIn.statusCode, 200);
		const signedIn = await latest("auth.signed_in", account.id);
		assert.equal(signedIn?.actorType, "user");
		assert.equal(signedIn?.actorId, account.id);

		const before = Date.now();
		const failed = await authCall(app, "/sign-in/email", {
			body: { email: account.email, password: "wrong-password" },
		});
		assert.equal(failed.statusCode, 401);
		const event = await latest("auth.sign_in_failed", null);
		assert.ok(event !== undefined && event.createdAt.getTime() >= before - 1000);
		assert.equal(event?.actorType, "anonymous");
		assert.equal(event?.metadata.status, 401);
		assert.ok(!JSON.stringify(event).includes(account.email));
	});

	it("records a sign-out by the session's user", async () => {
		const account = await signUp(app);
		const response = await authCall(app, "/sign-out", { body: {}, token: account.token });
		assert.equal(response.statusCode, 200);
		const event = await latest("auth.signed_out", account.id);
		assert.equal(event?.actorId, account.id);
	});

	it("records a role change by the superuser who made it", async () => {
		const admin = await signUp(app);
		await promote(app, admin);
		const target = await signUp(app);
		const response = await app.inject({
			method: "POST",
			url: "/api/auth/admin/set-role",
			headers: { ...bearer(admin.token), origin: app.env.AUTH_BASE_URL },
			payload: { userId: target.id, role: "superuser" },
		});
		assert.equal(response.statusCode, 200);
		const event = await latest("admin.role_changed", target.id);
		assert.equal(event?.actorId, admin.id);
		assert.deepEqual(event?.after, { role: "superuser" });
	});
});
