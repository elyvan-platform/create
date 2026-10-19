import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { authCall, bearer, signUp, type TestUser, testApp } from "../testing/auth.ts";
import { createTenant, join, type TestTenant } from "../testing/tenancy.ts";

// Tenant permissions (src/auth/permissions.ts): roles decide, per tenant, what a member may do.
describe("permissions", () => {
	let app: FastifyInstance;

	before(async () => {
		app = await testApp(
			(routes) => {
				const guards = [routes.authenticate, routes.requireTenant];
				routes.get(
					"/test/:tenant/projects",
					{ preHandler: [...guards, routes.requirePermission({ project: ["read"] })] },
					async () => ({ ok: true }),
				);
				routes.post(
					"/test/:tenant/projects",
					{ preHandler: [...guards, routes.requirePermission({ project: ["write"] })] },
					async () => ({ ok: true }),
				);
			},
			{ policies: false },
		);
	});

	after(async () => {
		await app.close();
	});

	const read = (tenant: TestTenant, account: TestUser) =>
		app.inject({
			method: "GET",
			url: `/test/${tenant.slug}/projects`,
			headers: bearer(account.token),
		});
	const write = (tenant: TestTenant, account: TestUser) =>
		app.inject({
			method: "POST",
			url: `/test/${tenant.slug}/projects`,
			headers: bearer(account.token),
		});

	async function tenantWith(role: string) {
		const owner = await signUp(app);
		const account = await signUp(app);
		const tenant = await createTenant(app, owner);
		await join(app, tenant, account, role);
		return { owner, account, tenant };
	}

	it("lets the owner read and write", async () => {
		const { owner, tenant } = await tenantWith("member");
		assert.equal((await read(tenant, owner)).statusCode, 200);
		assert.equal((await write(tenant, owner)).statusCode, 200);
	});

	it("lets a member read but not write", async () => {
		const { account, tenant } = await tenantWith("member");
		assert.equal((await read(tenant, account)).statusCode, 200);
		const response = await write(tenant, account);
		assert.equal(response.statusCode, 403);
		assert.deepEqual(response.json(), { error: "forbidden" });
	});

	it("allows an action when any of the member's roles allows it", async () => {
		const { account, tenant } = await tenantWith("member,admin");
		assert.equal((await write(tenant, account)).statusCode, 200);
	});

	it("grants nothing for an unknown role", async () => {
		const { account, tenant } = await tenantWith("auditor");
		assert.equal((await read(tenant, account)).statusCode, 403);
	});

	it("does not carry roles across tenants", async () => {
		const { owner, tenant } = await tenantWith("member");
		const other = await tenantWith("member");
		assert.equal((await write(tenant, owner)).statusCode, 200);
		const response = await write(other.tenant, owner);
		assert.equal(response.statusCode, 404);
		assert.deepEqual(response.json(), { error: "tenant_not_found" });
	});

	it("applies the same roles to the organization API", async () => {
		const { account: plainMember, tenant } = await tenantWith("member");
		const admin = await signUp(app);
		await join(app, tenant, admin, "admin");
		const body = (email: string) => ({ email, role: "member", organizationId: tenant.id });
		const asMember = await authCall(app, "/organization/invite-member", {
			body: body("invited-by-member@example.com"),
			token: plainMember.token,
		});
		assert.equal(asMember.statusCode, 403);
		const asAdmin = await authCall(app, "/organization/invite-member", {
			body: body("invited-by-admin@example.com"),
			token: admin.token,
		});
		assert.equal(asAdmin.statusCode, 200);
	});
});
