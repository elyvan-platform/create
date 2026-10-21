import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { authCall, signUp, testApp } from "../testing/auth.ts";
import { latestEmailTo } from "../testing/mailpit.ts";
import { createTenant } from "../testing/tenancy.ts";

// Tenant invitations through the development inbox (Mailpit).
describe("invitation emails", () => {
	let app: FastifyInstance;

	before(async () => {
		app = await testApp(() => {}, { policies: false });
	});

	after(async () => {
		await app.close();
	});

	it("emails the invitation, which the invitee accepts", async () => {
		const owner = await signUp(app);
		const tenant = await createTenant(app, owner);
		const invitee = await signUp(app);
		const invite = await authCall(app, "/organization/invite-member", {
			body: { email: invitee.email, role: "member", organizationId: tenant.id },
			token: owner.token,
		});
		assert.equal(invite.statusCode, 200);
		const email = await latestEmailTo(app, invitee.email);
		assert.match(email.subject, /^Invitation to /);
		const invitationId = /Invitation id: (\S+)/.exec(email.text)?.[1];
		assert.ok(invitationId);
		assert.ok(email.text.includes(`${app.env.INVITATION_URL}/${invitationId}`));
		const accept = await authCall(app, "/organization/accept-invitation", {
			body: { invitationId },
			token: invitee.token,
		});
		assert.equal(accept.statusCode, 200);
		assert.equal(accept.json().member.organizationId, tenant.id);
	});

	it("does not let someone else accept an invitation", async () => {
		const owner = await signUp(app);
		const tenant = await createTenant(app, owner);
		const email = `invitee-${randomUUID()}@example.com`;
		await authCall(app, "/organization/invite-member", {
			body: { email, role: "member", organizationId: tenant.id },
			token: owner.token,
		});
		const invitationId = /Invitation id: (\S+)/.exec((await latestEmailTo(app, email)).text)?.[1];
		const intruder = await signUp(app);
		const accept = await authCall(app, "/organization/accept-invitation", {
			body: { invitationId },
			token: intruder.token,
		});
		assert.equal(accept.statusCode, 403);
	});
});
