// Browser calls to Better Auth through this app's /api/auth proxy. Failures throw an `AuthError`
// whose message can be shown to the user; nothing fails silently.

export class AuthError extends Error {
	/** Better Auth's error code (e.g. `INVALID_EMAIL_OR_PASSWORD`), or `NETWORK_ERROR`. */
	readonly code: string;
	/** HTTP status, or `null` when no response arrived. */
	readonly status: number | null;

	constructor(code: string, status: number | null, message: string, options?: ErrorOptions) {
		super(message, options);
		this.name = "AuthError";
		this.code = code;
		this.status = status;
	}
}

type Body = Record<string, unknown> | null;

async function post(path: string, body: Record<string, unknown>): Promise<Body> {
	let response: Response;
	try {
		response = await fetch(`/api/auth${path}`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(body),
		});
	} catch (cause) {
		throw new AuthError(
			"NETWORK_ERROR",
			null,
			"Could not reach the server. Check your connection and try again.",
			{ cause },
		);
	}
	const data = (await response.json().catch(() => null)) as Body;
	if (!response.ok) {
		const code = typeof data?.code === "string" ? data.code : "UNKNOWN";
		const message =
			typeof data?.message === "string" ? data.message : `The server answered ${response.status}.`;
		throw new AuthError(code, response.status, message);
	}
	return data;
}

/** `two-factor`: the password was right; `verifyTwoFactor()` with a code completes the sign-in. */
export async function signIn(email: string, password: string): Promise<"signed-in" | "two-factor"> {
	const data = await post("/sign-in/email", { email, password });
	return data?.twoFactorRedirect === true ? "two-factor" : "signed-in";
}

/**
 * Checks a code from the authenticator app, or a backup code. Completes a sign-in that asked for a
 * second factor, and confirms a new enrolment.
 */
export async function verifyTwoFactor(code: string, kind: "totp" | "backup"): Promise<void> {
	await post(kind === "totp" ? "/two-factor/verify-totp" : "/two-factor/verify-backup-code", {
		code,
	});
}

export type Enrolment = {
	/** `otpauth://` link for the authenticator app; its `secret` can also be typed in. */
	readonly totpURI: string;
	/** One-time codes for when the authenticator is lost; shown once. */
	readonly backupCodes: readonly string[];
};

/** Starts enrolment; it takes effect once `verifyTwoFactor(code, "totp")` confirms a code. */
export async function enableTwoFactor(password: string): Promise<Enrolment> {
	const data = await post("/two-factor/enable", { password });
	const totpURI = data?.totpURI;
	const backupCodes = data?.backupCodes;
	if (typeof totpURI !== "string" || !Array.isArray(backupCodes)) {
		throw new AuthError("UNEXPECTED_RESPONSE", 200, "The server did not return the enrolment.");
	}
	return { totpURI, backupCodes: backupCodes.map(String) };
}

/** `verify-email`: the account exists, and the emailed link must be opened before signing in. */
export async function signUp(
	name: string,
	email: string,
	password: string,
	next = "/account",
): Promise<"signed-in" | "verify-email"> {
	// The emailed link verifies the address, then opens sign-in, which continues to `next`.
	const signIn = new URL("/sign-in", window.location.origin);
	signIn.searchParams.set("verified", "1");
	if (next !== "/account") {
		signIn.searchParams.set("next", next);
	}
	const data = await post("/sign-up/email", {
		name,
		email,
		password,
		callbackURL: signIn.toString(),
	});
	return typeof data?.token === "string" ? "signed-in" : "verify-email";
}

export async function signOut(): Promise<void> {
	await post("/sign-out", {});
}

/** Emails a reset link when the address has an account; the answer does not say whether it has. */
export async function requestPasswordReset(email: string): Promise<void> {
	await post("/request-password-reset", {
		email,
		redirectTo: `${window.location.origin}/reset-password`,
	});
}

/** Joins the tenant of an invitation addressed to the signed-in user. */
export async function acceptInvitation(invitationId: string): Promise<void> {
	await post("/organization/accept-invitation", { invitationId });
}

export async function rejectInvitation(invitationId: string): Promise<void> {
	await post("/organization/reject-invitation", { invitationId });
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
	await post("/reset-password", { token, newPassword });
}
