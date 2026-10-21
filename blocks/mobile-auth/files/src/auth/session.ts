import type { Identity } from "./identity.ts";

// The app's session with an API that has the auth block. The session token is sent as
// `Authorization: Bearer` (no cookies) and kept in `storage`; the API checks it on every request,
// so it decides what the user may do. Free of React Native imports, so it runs under `node --test`.

export type TokenStorage = {
	readonly get: () => Promise<string | null>;
	readonly set: (token: string) => Promise<void>;
	readonly delete: () => Promise<void>;
};

export type SessionState =
	| { readonly status: "loading" }
	| { readonly status: "signed-out" }
	| { readonly status: "signed-in"; readonly identity: Identity }
	/** The session could not be checked (e.g. offline); `restore()` tries again. */
	| { readonly status: "error"; readonly error: AuthError };

export class AuthError extends Error {
	/** Better Auth's error code (e.g. `INVALID_EMAIL_OR_PASSWORD`), the API's, or `NETWORK_ERROR`. */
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

export type AuthSession = {
	readonly getState: () => SessionState;
	readonly subscribe: (listener: () => void) => () => void;
	/** Reads the stored token and checks it with the API (`GET /me`). */
	readonly restore: () => Promise<void>;
	/** `two-factor`: the password was right; `verifySecondFactor()` with a code completes it. */
	readonly signIn: (email: string, password: string) => Promise<"signed-in" | "two-factor">;
	/** Completes a sign-in that asked for a second factor: a code from the app, or a backup code. */
	readonly verifySecondFactor: (code: string, kind: "totp" | "backup") => Promise<void>;
	/** `verify-email`: the account exists, and the emailed link must be opened before signing in. */
	readonly signUp: (
		name: string,
		email: string,
		password: string,
	) => Promise<"signed-in" | "verify-email">;
	/** Revokes the session on the API, then forgets it; throws (still signed in) when that fails. */
	readonly signOut: () => Promise<void>;
	/** `Authorization` for other API calls, e.g. the api-client package's `headers` option. */
	readonly authHeaders: () => Promise<Record<string, string>>;
};

type Options = {
	/** Base URL of the API, e.g. `EXPO_PUBLIC_API_URL`. */
	readonly baseUrl: string;
	readonly storage: TokenStorage;
	/** Defaults to the global `fetch`. */
	readonly fetch?: typeof fetch;
};

type Body = Record<string, unknown> | null;

export function createAuthSession(options: Options): AuthSession {
	const doFetch = options.fetch ?? fetch;
	const listeners = new Set<() => void>();
	let state: SessionState = { status: "loading" };

	function setState(next: SessionState): void {
		state = next;
		for (const listener of listeners) {
			listener();
		}
	}

	/** Better Auth's pending second-factor cookie from a sign-in, sent back in a header. */
	let pendingSecondFactor: string | null = null;

	async function call(
		method: "GET" | "POST",
		path: string,
		token: string | null,
		body?: Record<string, unknown>,
		extraHeaders: Record<string, string> = {},
	): Promise<{ response: Response; data: Body }> {
		let response: Response;
		try {
			response = await doFetch(new URL(path, options.baseUrl), {
				method,
				// The token is the credential; cookies would make Better Auth ask for an Origin.
				credentials: "omit",
				headers: {
					accept: "application/json",
					...(body === undefined ? {} : { "content-type": "application/json" }),
					...(token === null ? {} : { authorization: `Bearer ${token}` }),
					...extraHeaders,
				},
				...(body === undefined ? {} : { body: JSON.stringify(body) }),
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
		return { response, data };
	}

	function failure(response: Response, data: Body): AuthError {
		// Better Auth answers `{ code, message }`; the API's own guards `{ error }`.
		const code =
			typeof data?.code === "string"
				? data.code
				: typeof data?.error === "string"
					? data.error
					: "UNKNOWN";
		const message =
			typeof data?.message === "string" ? data.message : `The server answered ${response.status}.`;
		return new AuthError(code, response.status, message);
	}

	/** Checks `token` with the API: the identity, or `null` when the token is no longer valid. */
	async function identityOf(token: string): Promise<Identity | null> {
		const { response, data } = await call("GET", "/me", token);
		if (response.status === 401) {
			return null;
		}
		if (!response.ok) {
			throw failure(response, data);
		}
		return data as Identity;
	}

	async function start(token: string): Promise<void> {
		// A session started by any flow ends a second factor left pending by another.
		pendingSecondFactor = null;
		await options.storage.set(token);
		const identity = await identityOf(token);
		if (identity === null) {
			await options.storage.delete();
			throw new AuthError("UNAUTHORIZED", 401, "The new session was refused. Try again.");
		}
		setState({ status: "signed-in", identity });
	}

	/** The session token the bearer plugin returns in `set-auth-token`. */
	function tokenOf(response: Response, data: Body): string | null {
		const header = response.headers.get("set-auth-token");
		if (header !== null && header !== "") {
			return header;
		}
		return typeof data?.token === "string" ? data.token : null;
	}

	return {
		getState: () => state,
		subscribe: (listener) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		restore: async () => {
			setState({ status: "loading" });
			try {
				const token = await options.storage.get();
				const identity = token === null ? null : await identityOf(token);
				if (identity === null) {
					await options.storage.delete();
					setState({ status: "signed-out" });
				} else {
					setState({ status: "signed-in", identity });
				}
			} catch (error) {
				const authError =
					error instanceof AuthError
						? error
						: new AuthError("UNKNOWN", null, String(error), { cause: error });
				setState({ status: "error", error: authError });
			}
		},
		signIn: async (email, password) => {
			pendingSecondFactor = null;
			const { response, data } = await call("POST", "/api/auth/sign-in/email", null, {
				email,
				password,
			});
			if (!response.ok) {
				throw failure(response, data);
			}
			if (data?.twoFactorRedirect === true) {
				// React Native exposes Set-Cookie; the API takes the pending cookie back in a header.
				pendingSecondFactor =
					(response.headers.get("set-cookie") ?? "")
						.split(/,(?=\s*[^;,=\s]+=)/)
						.map((cookie) => cookie.split(";")[0]?.trim() ?? "")
						.find((cookie) => /^(__Secure-)?[\w-]+\.two_factor=/.test(cookie)) ?? null;
				if (pendingSecondFactor === null) {
					throw new AuthError(
						"TWO_FACTOR_UNAVAILABLE",
						response.status,
						"The server asked for a second factor without the means to give it.",
					);
				}
				return "two-factor";
			}
			const token = tokenOf(response, data);
			if (token === null) {
				throw new AuthError("NO_SESSION", response.status, "The server did not start a session.");
			}
			await start(token);
			return "signed-in";
		},
		verifySecondFactor: async (code, kind) => {
			if (pendingSecondFactor === null) {
				throw new AuthError("NO_PENDING_SIGN_IN", null, "Sign in again with your password first.");
			}
			const path =
				kind === "totp"
					? "/api/auth/two-factor/verify-totp"
					: "/api/auth/two-factor/verify-backup-code";
			const { response, data } = await call(
				"POST",
				path,
				null,
				{ code },
				{
					"x-two-factor-cookie": pendingSecondFactor,
				},
			);
			if (!response.ok) {
				throw failure(response, data);
			}
			const token = tokenOf(response, data);
			if (token === null) {
				throw new AuthError("NO_SESSION", response.status, "The server did not start a session.");
			}
			pendingSecondFactor = null;
			await start(token);
		},
		signUp: async (name, email, password) => {
			pendingSecondFactor = null;
			const { response, data } = await call("POST", "/api/auth/sign-up/email", null, {
				name,
				email,
				password,
			});
			if (!response.ok) {
				throw failure(response, data);
			}
			// With email verification required, sign-up starts no session.
			const token = tokenOf(response, data);
			if (token === null) {
				return "verify-email";
			}
			await start(token);
			return "signed-in";
		},
		signOut: async () => {
			pendingSecondFactor = null;
			const token = await options.storage.get();
			if (token !== null) {
				const { response, data } = await call("POST", "/api/auth/sign-out", token, {});
				// 401: the session had already ended on the server.
				if (!response.ok && response.status !== 401) {
					throw failure(response, data);
				}
			}
			await options.storage.delete();
			setState({ status: "signed-out" });
		},
		authHeaders: async (): Promise<Record<string, string>> => {
			const token = await options.storage.get();
			return token === null ? {} : { authorization: `Bearer ${token}` };
		},
	};
}
