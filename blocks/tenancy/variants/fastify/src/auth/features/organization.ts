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
	plugins: ({ accessControl, sendEmail, env }) => [
		organization({
			...(accessControl === undefined ? {} : { ac: accessControl.ac, roles: accessControl.roles }),
			// With the `email` block, invitations are emailed with a link to the web app's page that
			// accepts them (INVITATION_URL; web-auth's /invitations/<id>), and the id for other clients.
			...(sendEmail === undefined
				? {}
				: {
						sendInvitationEmail: async ({ id, email, organization: tenant, inviter }) => {
							await sendEmail({
								to: email,
								subject: `Invitation to ${tenant.name}`,
								text: `${inviter.user.name} invited you to ${tenant.name}. To accept, open:\n\n${env.INVITATION_URL.replace(/\/+$/, "")}/${id}\n\nInvitation id: ${id}`,
							});
						},
					}),
		}),
	],
};
