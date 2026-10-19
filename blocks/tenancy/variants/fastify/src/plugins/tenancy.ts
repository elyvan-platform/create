import { and, eq } from "drizzle-orm";
import type { FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import fp from "fastify-plugin";
import { member, organization } from "../db/schema/organization.ts";
import { identityOf } from "./auth.ts";

/** The tenant a route acts on, resolved from its `:tenant` slug and the caller's membership. */
export type Tenant = {
	readonly id: string;
	readonly slug: string;
	/** The caller's roles in this tenant. */
	readonly roles: readonly string[];
};

declare module "fastify" {
	interface FastifyInstance {
		/**
		 * Guard (after `authenticate`) for routes with a `:tenant` parameter: 404 `tenant_not_found`
		 * unless the tenant exists and the caller is a member. Platform roles grant no membership.
		 */
		readonly requireTenant: preHandlerAsyncHookHandler;
	}
	interface FastifyRequest {
		/** Set by `app.requireTenant`; read it with `tenantOf(request)`. */
		tenant: Tenant | null;
	}
}

/**
 * The tenant of a route guarded by `app.requireTenant`. Use its `id` to filter every query; never
 * a tenant id sent by the client.
 */
export function tenantOf(request: FastifyRequest): Tenant {
	if (request.tenant === null) {
		throw new Error("tenantOf() needs the app.requireTenant guard on the route.");
	}
	return request.tenant;
}

function tenantParam(request: FastifyRequest): string | null {
	const params: unknown = request.params;
	return typeof params === "object" &&
		params !== null &&
		"tenant" in params &&
		typeof params.tenant === "string"
		? params.tenant
		: null;
}

/** Tenancy layer: resolves the tenant of a request and checks membership. */
export const plugin = fp(
	async (app) => {
		app.decorateRequest("tenant", null);

		app.decorate("requireTenant", async (request: FastifyRequest, reply: FastifyReply) => {
			const slug = tenantParam(request);
			if (slug === null) {
				throw new Error("app.requireTenant needs a route with a :tenant parameter.");
			}
			const [row] = await app.db
				.select({ id: organization.id, slug: organization.slug, role: member.role })
				.from(organization)
				.innerJoin(member, eq(member.organizationId, organization.id))
				.where(and(eq(organization.slug, slug), eq(member.userId, identityOf(request).userId)))
				.limit(1);
			// The same answer whether the tenant does not exist or the caller is not a member.
			if (row === undefined) {
				return reply.code(404).send({ error: "tenant_not_found" });
			}
			request.tenant = {
				id: row.id,
				slug: row.slug,
				roles: row.role.split(",").map((role) => role.trim()),
			};
		});
	},
	{ name: "tenancy", dependencies: ["auth", "database"] },
);
