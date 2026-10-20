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

/** The signed-in user, or `null` without a valid session. Other refusals and failures throw. */
export async function getIdentity(): Promise<Identity | null> {
	const response = await fetch(new URL("/me", loadEnv().API_URL), {
		headers: await sessionHeaders(),
		cache: "no-store",
	});
	if (response.status === 401) {
		return null;
	}
	if (!response.ok) {
		const body = (await response.json().catch(() => null)) as { error?: string } | null;
		throw new Error(`GET /me failed with ${response.status} (${body?.error ?? "no error code"}).`);
	}
	return (await response.json()) as Identity;
}

/** The signed-in user; redirects to /sign-in without a valid session. */
export async function requireIdentity(): Promise<Identity> {
	const identity = await getIdentity();
	if (identity === null) {
		redirect("/sign-in");
	}
	return identity;
}
