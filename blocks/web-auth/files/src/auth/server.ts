import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { loadEnv } from "../env/load.ts";
import type { Identity } from "./identity.ts";

// Server-only helpers (server components, route handlers, server actions): the session cookie the
// proxy set is forwarded to the API, which checks it on every request.

/** Headers carrying the user's session, for server-side calls to the API on their behalf. */
export async function sessionHeaders(): Promise<Record<string, string>> {
	const cookie = (await cookies())
		.getAll()
		.filter(({ name }) => name.includes("better-auth."))
		.map(({ name, value }) => `${name}=${value}`)
		.join("; ");
	return cookie === "" ? {} : { cookie };
}

export type SessionState =
	| { readonly status: "signed-out" }
	| { readonly status: "signed-in"; readonly identity: Identity }
	/** Signed in, but the API requires a second factor first (superusers, `security` block). */
	| { readonly status: "mfa-enrollment-required" };

/** What `GET /me` says about the session. Other refusals and failures throw. */
export async function getSession(): Promise<SessionState> {
	const response = await fetch(new URL("/me", loadEnv().API_URL), {
		headers: await sessionHeaders(),
		cache: "no-store",
	});
	if (response.status === 401) {
		return { status: "signed-out" };
	}
	const body = (await response.json().catch(() => null)) as { error?: string } | null;
	if (response.status === 403 && body?.error === "mfa_enrollment_required") {
		return { status: "mfa-enrollment-required" };
	}
	if (!response.ok) {
		throw new Error(`GET /me failed with ${response.status} (${body?.error ?? "no error code"}).`);
	}
	return { status: "signed-in", identity: body as Identity };
}

export type Features = {
	/** The API offers two-factor authentication (its `security` block). */
	readonly twoFactor: boolean;
};

/** What the API's configuration offers (`GET /auth/features`); an API without the route offers none. */
export async function getFeatures(): Promise<Features> {
	const response = await fetch(new URL("/auth/features", loadEnv().API_URL), { cache: "no-store" });
	if (response.status === 404) {
		return { twoFactor: false };
	}
	if (!response.ok) {
		throw new Error(`GET /auth/features failed with ${response.status}.`);
	}
	const body = (await response.json()) as Partial<Features>;
	return { twoFactor: body.twoFactor === true };
}

/** The signed-in user, or `null` without a valid session (or before a required enrolment). */
export async function getIdentity(): Promise<Identity | null> {
	const session = await getSession();
	return session.status === "signed-in" ? session.identity : null;
}

/**
 * The signed-in user. Redirects to /sign-in without a valid session, and to /account/two-factor
 * while the API requires a second factor to be set up.
 */
export async function requireIdentity(): Promise<Identity> {
	const session = await getSession();
	if (session.status === "signed-out") {
		redirect("/sign-in");
	}
	if (session.status === "mfa-enrollment-required") {
		redirect("/account/two-factor");
	}
	return session.identity;
}
