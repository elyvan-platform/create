import { organization } from "better-auth/plugins";
import * as tables from "../../db/schema/organization.ts";
import type { AuthFeature } from "../feature.ts";

// Tenancy layer (ADR 0014): tenants are Better Auth organizations. Any user may create one and
// becomes its owner; members and invitations are managed under /api/auth/organization. Tenant
// permissions come from the permissions block when it is present (src/auth/permissions.ts),
// otherwise from Better Auth's default owner, admin and member roles.

export const feature: AuthFeature = {
	schema: tables,
	plugins: ({ accessControl }) => [
		organization({
			...(accessControl === undefined ? {} : { ac: accessControl.ac, roles: accessControl.roles }),
		}),
	],
};
