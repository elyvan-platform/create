import { organization } from "better-auth/plugins";
import * as tables from "../../db/schema/organization.ts";
import type { AuthFeature } from "../feature.ts";

// Tenancy layer (ADR 0014): tenants are Better Auth organizations. Any user may create one and
// becomes its owner; members and invitations are managed under /api/auth/organization. Tenant
// permissions come from the permissions block when it is present (src/auth/permissions.ts),
// otherwise from Better Auth's default owner, admin and member roles. With the email block,
// invitations are emailed.

export const feature: AuthFeature = {
	schema: tables,
	plugins: ({ accessControl, sendEmail }) => [
		organization({
			...(accessControl === undefined ? {} : { ac: accessControl.ac, roles: accessControl.roles }),
			// With the `email` block, invitations are emailed; the web app accepts them with the id.
			...(sendEmail === undefined
				? {}
				: {
						sendInvitationEmail: async ({ id, email, organization: tenant, inviter }) => {
							await sendEmail({
								to: email,
								subject: `Invitation to ${tenant.name}`,
								text: `${inviter.user.name} invited you to ${tenant.name}. Invitation id: ${id}`,
							});
						},
					}),
		}),
	],
};
