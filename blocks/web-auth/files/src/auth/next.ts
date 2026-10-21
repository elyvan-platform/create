/**
 * Where to go after signing in: a path on this site from the `next` query parameter, or /account.
 * Anything else (`//host`, `https://…`) is ignored, so the parameter cannot send users elsewhere.
 */
export function nextPath(value: unknown): string {
	return typeof value === "string" &&
		value.startsWith("/") &&
		!value.startsWith("//") &&
		!value.startsWith("/\\")
		? value
		: "/account";
}

/** `path` with `next` carried over, unless it is the default. */
export function withNext(path: string, next: string): string {
	return next === "/account"
		? path
		: `${path}${path.includes("?") ? "&" : "?"}next=${encodeURIComponent(next)}`;
}
