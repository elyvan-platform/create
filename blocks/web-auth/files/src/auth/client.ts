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

export async function signIn(email: string, password: string): Promise<void> {
	const data = await post("/sign-in/email", { email, password });
	if (data?.twoFactorRedirect === true) {
		throw new AuthError(
			"TWO_FACTOR_REQUIRED",
			200,
			"This account uses two-factor authentication, which this app does not support yet.",
		);
	}
}

/** `verify-email`: the account exists, and the emailed link must be opened before signing in. */
export async function signUp(
	name: string,
	email: string,
	password: string,
): Promise<"signed-in" | "verify-email"> {
	const data = await post("/sign-up/email", {
		name,
		email,
		password,
		callbackURL: `${window.location.origin}/sign-in?verified=1`,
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

export async function resetPassword(token: string, newPassword: string): Promise<void> {
	await post("/reset-password", { token, newPassword });
}
