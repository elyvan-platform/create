/** The signed-in user, as the API's `GET /me` returns it. For display only: the API decides access. */
export type Identity = {
	readonly userId: string;
	readonly email: string;
	readonly name: string;
	readonly platformRole: "user" | "superuser";
	readonly twoFactorEnabled: boolean;
	readonly sessionId: string;
	readonly activeOrganizationId: string | null;
};
