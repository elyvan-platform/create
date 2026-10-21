import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { tenantOf } from "../plugins/tenancy.ts";
import { authCall, bearer, promote, signUp, testApp } from "../testing/auth.ts";
import { createTenant, join } from "../testing/tenancy.ts";

// Tenant isolation: a caller reaches a tenant only through a membership, whatever the client sends.
// Policies of other layers are off; the superuser case is about tenancy, not MFA.
describe("tenancy", () => {
	let app: FastifyInstance;

	before(async () => {
		app = await testApp(
			(routes) => {
				routes.post(
					"/test/:tenant/whoami",
					{ preHandler: [routes.authenticate, routes.requireTenant] },
					async (request) => ({ tenantId: tenantOf(request).id, roles: tenantOf(request).roles }),
				);
			},
			{ policies: false },
		);
	});

	after(async () => {
		await app.close();
	});

	const whoami = (slug: string, token: string, payload: Record<string, string> = {}) =>
		app.inject({ method: "POST", url: `/test/${slug}/whoami`, headers: bearer(token), payload });

	it("tells clients that tenants are available", async () => {
		const response = await app.inject({ method: "GET", url: "/auth/features" });
		assert.equal(response.json().tenancy, true);
	});

	it("resolves the tenant for its members", async () => {
		const owner = await signUp(app);
		const tenant = await createTenant(app, owner);
		const response = await whoami(tenant.slug, owner.token);
		assert.equal(response.statusCode, 200);
		assert.deepEqual(response.json(), { tenantId: tenant.id, roles: ["owner"] });
	});

	it("refuses a tenant the caller is not a member of, as if it did not exist", async () => {
		const owner = await signUp(app);
		const outsider = await signUp(app);
		const tenant = await createTenant(app, owner);
		const foreign = await whoami(tenant.slug, outsider.token);
		const missing = await whoami("no-such-tenant", outsider.token);
		assert.equal(foreign.statusCode, 404);
		assert.deepEqual(foreign.json(), { error: "tenant_not_found" });
		assert.deepEqual(missing.json(), foreign.json());
	});

	it("keeps members of one tenant out of another", async () => {
		const first = await signUp(app);
		const second = await signUp(app);
		const tenantA = await createTenant(app, first);
		const tenantB = await createTenant(app, second);
		assert.equal((await whoami(tenantA.slug, second.token)).statusCode, 404);
		assert.equal((await whoami(tenantB.slug, first.token)).statusCode, 404);
	});

	it("ignores tenant ids sent by the client", async () => {
		const first = await signUp(app);
		const second = await signUp(app);
		const tenantA = await createTenant(app, first);
		const tenantB = await createTenant(app, second);
		const response = await whoami(tenantA.slug, first.token, {
			tenantId: tenantB.id,
			organizationId: tenantB.id,
		});
		assert.equal(response.json().tenantId, tenantA.id);
	});

	it("gives superusers no access to tenants they are not members of", async () => {
		const owner = await signUp(app);
		const superuser = await signUp(app);
		await promote(app, superuser);
		const tenant = await createTenant(app, owner);
		assert.equal((await whoami(tenant.slug, superuser.token)).statusCode, 404);
	});

	it("reports every role of a member", async () => {
		const owner = await signUp(app);
		const account = await signUp(app);
		const tenant = await createTenant(app, owner);
		await join(app, tenant, account, "member,admin");
		assert.deepEqual((await whoami(tenant.slug, account.token)).json().roles, ["member", "admin"]);
	});

	it("requires a session", async () => {
		const response = await app.inject({ method: "POST", url: "/test/any/whoami" });
		assert.equal(response.statusCode, 401);
	});

	it("keeps the organization API to members", async () => {
		const owner = await signUp(app);
		const outsider = await signUp(app);
		const tenant = await createTenant(app, owner);
		const invite = await authCall(app, "/organization/invite-member", {
			body: { email: "someone@example.com", role: "member", organizationId: tenant.id },
			token: outsider.token,
		});
		assert.equal(invite.statusCode, 400);
		assert.equal(invite.json().code, "MEMBER_NOT_FOUND");
		const read = await authCall(
			app,
			`/organization/get-full-organization?organizationId=${tenant.id}`,
			{ token: outsider.token },
		);
		assert.equal(read.statusCode, 403);
	});
});
