import { createAccessControl } from "better-auth/plugins/access";
import {
	adminAc,
	defaultStatements,
	memberAc,
	ownerAc,
} from "better-auth/plugins/organization/access";

// Tenant permissions (ADR 0014): what each role may do inside a tenant, as resource → actions.
// `organization`, `member`, `invitation`, `team` and `ac` are Better Auth's own (they guard
// /api/auth/organization/*); add the app's resources next to `project`, which is an example.
// A member may hold several roles; an action is allowed when any of them allows it.

export const statements = {
	...defaultStatements,
	project: ["read", "write"],
} as const;

export const ac = createAccessControl(statements);

export const roles = {
	owner: ac.newRole({ ...ownerAc.statements, project: ["read", "write"] }),
	admin: ac.newRole({ ...adminAc.statements, project: ["read", "write"] }),
	member: ac.newRole({ ...memberAc.statements, project: ["read"] }),
};

/** Permissions a route needs, e.g. `{ project: ["write"] }`. */
export type Permissions = {
	readonly [Resource in keyof typeof statements]?: readonly (typeof statements)[Resource][number][];
};

/** Whether any of `memberRoles` grants every permission in `required`. Unknown roles grant nothing. */
export function allows(memberRoles: readonly string[], required: Permissions): boolean {
	const request = Object.fromEntries(
		Object.entries(required).map(([resource, actions]) => [resource, [...actions]]),
	);
	return memberRoles.some((role) => {
		const definition = Object.hasOwn(roles, role) ? roles[role as keyof typeof roles] : undefined;
		return definition?.authorize(request).success === true;
	});
}
