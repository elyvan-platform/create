import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { member } from "../db/schema/organization.ts";
import { authCall, type TestUser } from "./auth.ts";

// Helpers for the tenancy integration tests.

export type TestTenant = { readonly id: string; readonly slug: string };

/** Creates a tenant through the API; `owner` becomes its owner. */
export async function createTenant(app: FastifyInstance, owner: TestUser): Promise<TestTenant> {
	const slug = `tenant-${randomUUID()}`;
	const response = await authCall(app, "/organization/create", {
		body: { name: "Test Tenant", slug },
		token: owner.token,
	});
	if (response.statusCode !== 200) {
		throw new Error(`Creating a tenant failed (${response.statusCode}): ${response.body}`);
	}
	return { id: response.json<{ id: string }>().id, slug };
}

/** Adds a user to a tenant with the given roles (comma-separated), as an accepted invitation does. */
export async function join(
	app: FastifyInstance,
	tenant: TestTenant,
	account: TestUser,
	role: string,
): Promise<void> {
	await app.db
		.insert(member)
		.values({ id: randomUUID(), organizationId: tenant.id, userId: account.id, role });
}
