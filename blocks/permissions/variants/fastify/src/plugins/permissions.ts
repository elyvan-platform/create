import type { FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import fp from "fastify-plugin";
import { allows, type Permissions } from "../auth/permissions.ts";
import { tenantOf } from "./tenancy.ts";

declare module "fastify" {
	interface FastifyInstance {
		/**
		 * Guard (after `requireTenant`): 403 `forbidden` unless the caller's roles in the tenant grant
		 * `permissions` (src/auth/permissions.ts).
		 */
		requirePermission(permissions: Permissions): preHandlerAsyncHookHandler;
	}
}

/** Permissions layer: checks the caller's tenant roles against the permissions a route needs. */
export const plugin = fp(
	async (app) => {
		app.decorate("requirePermission", (permissions: Permissions) => {
			return async (request: FastifyRequest, reply: FastifyReply) => {
				if (!allows(tenantOf(request).roles, permissions)) {
					return reply.code(403).send({ error: "forbidden" });
				}
			};
		});
	},
	{ name: "permissions", dependencies: ["tenancy"] },
);
