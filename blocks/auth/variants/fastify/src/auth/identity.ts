/** Platform authority: `superuser` is the only global role; anything else is `user` (fail-closed). */
export type PlatformRole = "user" | "superuser";

/** The authenticated caller, as the API sees it after `app.authenticate`. */
export type Identity = {
	readonly userId: string;
	readonly email: string;
	readonly name: string;
	readonly platformRole: PlatformRole;
	readonly twoFactorEnabled: boolean;
	readonly sessionId: string;
	readonly activeOrganizationId: string | null;
};

type SessionResult = {
	readonly user: Record<string, unknown> & { id: string; email: string; name: string };
	readonly session: Record<string, unknown> & { id: string };
};

/** Maps a Better Auth session to an identity; unknown or missing roles become `user`. */
export function toIdentity({ user, session }: SessionResult): Identity {
	const roles =
		typeof user.role === "string" ? user.role.split(",").map((role) => role.trim()) : [];
	return {
		userId: user.id,
		email: user.email,
		name: user.name,
		platformRole: roles.includes("superuser") ? "superuser" : "user",
		twoFactorEnabled: user.twoFactorEnabled === true,
		sessionId: session.id,
		activeOrganizationId:
			typeof session.activeOrganizationId === "string" ? session.activeOrganizationId : null,
	};
}
