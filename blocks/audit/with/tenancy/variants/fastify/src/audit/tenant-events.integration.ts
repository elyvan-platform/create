import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { auditEvent } from "../db/schema/audit.ts";
import { authCall, signUp, testApp } from "../testing/auth.ts";
import { createTenant } from "../testing/tenancy.ts";

// Tenant membership changes made through Better Auth's organization routes, recorded with the
// tenant they belong to.

describe("tenant events", () => {
	let app: FastifyInstance;

	before(async () => {
		app = await testApp(() => {}, { policies: false });
	});

	after(async () => {
		await app.close();
	});

	it("records an invitation and a role change in the tenant", async () => {
		const owner = await signUp(app);
		const tenant = await createTenant(app, owner);
		const created = await app.db
			.select()
			.from(auditEvent)
			.where(and(eq(auditEvent.action, "tenant.created"), eq(auditEvent.tenantId, tenant.id)));
		assert.equal(created[0]?.actorId, owner.id);

		const invitee = await signUp(app);
		const invite = await authCall(app, "/organization/invite-member", {
			body: { email: invitee.email, role: "member", organizationId: tenant.id },
			token: owner.token,
		});
		assert.equal(invite.statusCode, 200);
		const accept = await authCall(app, "/organization/accept-invitation", {
			body: { invitationId: invite.json().id },
			token: invitee.token,
		});
		assert.equal(accept.statusCode, 200);
		const memberId: string = accept.json().member.id;
		const change = await authCall(app, "/organization/update-member-role", {
			body: { memberId, role: "admin", organizationId: tenant.id },
			token: owner.token,
		});
		assert.equal(change.statusCode, 200);

		const events = await app.db.select().from(auditEvent).where(eq(auditEvent.tenantId, tenant.id));
		const actions = events.map((event) => event.action);
		assert.ok(actions.includes("tenant.member_invited"));
		assert.ok(actions.includes("tenant.invitation_accepted"));
		const roleChange = events.find((event) => event.action === "tenant.member_role_changed");
		assert.equal(roleChange?.actorId, owner.id);
		assert.equal(roleChange?.entityId, memberId);
		assert.deepEqual(roleChange?.after, { role: "admin" });
		assert.ok(!JSON.stringify(events).includes(invitee.email));
	});

	it("records the tenant the session acts in, and never a member's email", async () => {
		const owner = await signUp(app);
		const tenant = await createTenant(app, owner);
		const member = await signUp(app);
		const invite = await authCall(app, "/organization/invite-member", {
			body: { email: member.email, role: "member", organizationId: tenant.id },
			token: owner.token,
		});
		const accept = await authCall(app, "/organization/accept-invitation", {
			body: { invitationId: invite.json().id },
			token: member.token,
		});
		const memberId: string = accept.json().member.id;
		// Without organizationId, Better Auth uses the session's active tenant.
		await authCall(app, "/organization/set-active", {
			body: { organizationId: tenant.id },
			token: owner.token,
		});
		const change = await authCall(app, "/organization/update-member-role", {
			body: { memberId, role: "admin" },
			token: owner.token,
		});
		assert.equal(change.statusCode, 200);
		const removal = await authCall(app, "/organization/remove-member", {
			body: { memberIdOrEmail: member.email, organizationId: tenant.id },
			token: owner.token,
		});
		assert.equal(removal.statusCode, 200);

		const events = await app.db.select().from(auditEvent).where(eq(auditEvent.tenantId, tenant.id));
		const roleChange = events.find((event) => event.action === "tenant.member_role_changed");
		assert.equal(roleChange?.entityId, memberId);
		const removed = events.find((event) => event.action === "tenant.member_removed");
		assert.equal(removed?.entityId, memberId);
		assert.ok(!JSON.stringify(events).includes(member.email));
	});
});
