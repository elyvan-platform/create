import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, bearer } from "better-auth/plugins";
import { createAccessControl } from "better-auth/plugins/access";
import { defaultStatements } from "better-auth/plugins/admin/access";
import type { Database } from "../db/client.ts";
import * as tables from "../db/schema/auth.ts";
import type { Env } from "../env/index.ts";
import { appVersion } from "../version.ts";
import { loadFeatures } from "./feature.ts";

// Better Auth configuration (ADR 0014, option A). The API is the authority: clients hold a session
// token (cookie on the web, `Authorization: Bearer` elsewhere) that the server checks on every
// request, so revoking a session takes effect immediately. Blocks extend it through
// src/auth/features/.

const platformAc = createAccessControl(defaultStatements);

/** Platform roles for the admin plugin: `superuser` manages users and sessions; `user` nothing. */
const platformRoles = {
	user: platformAc.newRole({ user: [], session: [] }),
	superuser: platformAc.newRole({
		user: [
			"create",
			"list",
			"set-role",
			"ban",
			"delete",
			"set-password",
			"set-email",
			"get",
			"update",
		],
		session: ["list", "revoke", "delete"],
	}),
};

export async function createAuth({ env, db }: { readonly env: Env; readonly db: Database }) {
	if (env.AUTH_SECRET.length < 32) {
		throw new Error("AUTH_SECRET must be at least 32 characters long.");
	}
	const features = await loadFeatures();
	const sendEmail = features.find((feature) => feature.emailSender)?.emailSender?.(env);
	const context = {
		env,
		accessControl: features.find((feature) => feature.accessControl)?.accessControl,
		sendEmail,
	};
	return betterAuth({
		appName: appVersion.name,
		baseURL: env.AUTH_BASE_URL,
		secret: env.AUTH_SECRET,
		trustedOrigins: (env.AUTH_TRUSTED_ORIGINS ?? "")
			.split(",")
			.map((origin) => origin.trim())
			.filter((origin) => origin !== ""),
		database: drizzleAdapter(db, {
			provider: "pg",
			schema: Object.assign({}, tables, ...features.map((feature) => feature.schema ?? {})),
		}),
		// Password reset and email verification need the `email` block; with it, an unverified
		// address cannot sign in unless AUTH_REQUIRE_EMAIL_VERIFICATION is false.
		emailAndPassword: {
			enabled: true,
			...(sendEmail === undefined
				? {}
				: {
						requireEmailVerification: env.AUTH_REQUIRE_EMAIL_VERIFICATION,
						sendResetPassword: async ({ user, url }) => {
							await sendEmail({
								to: user.email,
								subject: "Reset your password",
								text: `Someone asked to reset the password of this account. To choose a new one, open:\n\n${url}\n\nIf it was not you, ignore this email.`,
							});
						},
					}),
		},
		...(sendEmail === undefined
			? {}
			: {
					emailVerification: {
						sendOnSignUp: true,
						sendVerificationEmail: async ({ user, url }) => {
							await sendEmail({
								to: user.email,
								subject: "Confirm your email address",
								text: `Confirm the email address of your account by opening:\n\n${url}`,
							});
						},
					},
				}),
		// Every request reads the session from the database, so revocation is immediate.
		session: { cookieCache: { enabled: false } },
		// Impersonation is out of scope (discovery §2.5).
		disabledPaths: ["/admin/impersonate-user", "/admin/stop-impersonating"],
		telemetry: { enabled: false },
		plugins: [
			bearer(),
			admin({
				ac: platformAc,
				roles: platformRoles,
				defaultRole: "user",
				adminRoles: ["superuser"],
			}),
			...features.flatMap((feature) => feature.plugins?.(context) ?? []),
		],
	});
}

export type Auth = Awaited<ReturnType<typeof createAuth>>;
