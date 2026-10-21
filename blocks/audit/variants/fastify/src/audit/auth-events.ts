import type { AuditEventInput } from "./audit.ts";

// The Better Auth routes recorded in the audit log, by path under /api/auth. Each turns the request
// body and the JSON answer into an event; the actor is the session's user (or anonymous).

type Body = Record<string, unknown>;

export type AuthEventRule = {
	/** Also record refusals (4xx) of this route, e.g. failed sign-ins. */
	readonly failures?: string;
	/** The event of a successful call; `actor` is the user the session belonged to, if any. */
	readonly event: (body: Body, answer: Body, actor: string | null) => AuditEventInput;
};

const text = (value: unknown): string | null => (typeof value === "string" ? value : null);
const nested = (value: unknown, key: string): unknown =>
	typeof value === "object" && value !== null ? (value as Body)[key] : undefined;

export const authEventRules: Readonly<Record<string, AuthEventRule>> = {
	"/sign-in/email": {
		failures: "auth.sign_in_failed",
		event: (_body, answer) => ({
			action: answer.twoFactorRedirect === true ? "auth.second_factor_requested" : "auth.signed_in",
			entityType: "user",
			entityId: text(nested(answer.user, "id")),
		}),
	},
	"/two-factor/verify-totp": {
		failures: "auth.second_factor_failed",
		event: (_body, answer, actor) => ({
			action: "auth.second_factor_verified",
			entityType: "user",
			entityId: text(nested(answer.user, "id")) ?? actor,
		}),
	},
	"/two-factor/verify-backup-code": {
		failures: "auth.second_factor_failed",
		event: (_body, answer, actor) => ({
			action: "auth.backup_code_used",
			entityType: "user",
			entityId: text(nested(answer.user, "id")) ?? actor,
		}),
	},
	"/two-factor/disable": {
		event: (_body, _answer, actor) => ({
			action: "auth.two_factor_disabled",
			entityType: "user",
			entityId: actor,
		}),
	},
	"/sign-up/email": {
		event: (_body, answer) => ({
			action: "auth.signed_up",
			entityType: "user",
			entityId: text(nested(answer.user, "id")),
		}),
	},
	"/sign-out": {
		event: (_body, _answer, actor) => ({
			action: "auth.signed_out",
			entityType: "user",
			entityId: actor,
		}),
	},
	"/reset-password": {
		failures: "auth.password_reset_failed",
		event: () => ({ action: "auth.password_reset", entityType: "user" }),
	},
	"/admin/set-role": {
		event: (body) => ({
			action: "admin.role_changed",
			entityType: "user",
			entityId: text(body.userId),
			after: { role: body.role },
		}),
	},
	"/admin/ban-user": {
		event: (body) => ({
			action: "admin.user_banned",
			entityType: "user",
			entityId: text(body.userId),
			metadata: { reason: body.banReason, expiresIn: body.banExpiresIn },
		}),
	},
	"/admin/unban-user": {
		event: (body) => ({
			action: "admin.user_unbanned",
			entityType: "user",
			entityId: text(body.userId),
		}),
	},
	"/admin/revoke-user-session": {
		event: () => ({ action: "admin.session_revoked", entityType: "session" }),
	},
	"/admin/revoke-user-sessions": {
		event: (body) => ({
			action: "admin.sessions_revoked",
			entityType: "user",
			entityId: text(body.userId),
		}),
	},
	"/admin/set-user-password": {
		event: (body) => ({
			action: "admin.password_set",
			entityType: "user",
			entityId: text(body.userId),
		}),
	},
	"/admin/remove-user": {
		event: (body) => ({
			action: "admin.user_removed",
			entityType: "user",
			entityId: text(body.userId),
		}),
	},
	"/organization/create": {
		event: (_body, answer) => ({
			action: "tenant.created",
			entityType: "tenant",
			entityId: text(answer.id),
			tenantId: text(answer.id),
		}),
	},
	"/organization/delete": {
		event: (body) => ({
			action: "tenant.deleted",
			entityType: "tenant",
			entityId: text(body.organizationId),
			tenantId: text(body.organizationId),
		}),
	},
	"/organization/invite-member": {
		event: (body, answer) => ({
			action: "tenant.member_invited",
			entityType: "invitation",
			entityId: text(answer.id),
			tenantId: text(body.organizationId) ?? text(answer.organizationId),
			after: { role: body.role },
		}),
	},
	"/organization/accept-invitation": {
		event: (body, answer) => ({
			action: "tenant.invitation_accepted",
			entityType: "member",
			entityId: text(nested(answer.member, "id")),
			tenantId: text(nested(answer.member, "organizationId")),
			metadata: { invitationId: body.invitationId },
		}),
	},
	// The answer names the member and its tenant: the request may omit the tenant (the session's
	// active one is used) and may name the member by email, which must not reach the log.
	"/organization/update-member-role": {
		event: (body, answer) => ({
			action: "tenant.member_role_changed",
			entityType: "member",
			entityId: text(answer.id) ?? text(body.memberId),
			tenantId: text(answer.organizationId) ?? text(body.organizationId),
			after: { role: body.role },
		}),
	},
	"/organization/remove-member": {
		event: (_body, answer) => ({
			action: "tenant.member_removed",
			entityType: "member",
			entityId: text(nested(answer.member, "id")),
			tenantId: text(nested(answer.member, "organizationId")),
		}),
	},
};
