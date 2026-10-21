const base = "http://next.invalid";

/**
 * Where to go after signing in: a path on this site from the `next` query parameter, or /account.
 * The value is parsed the way the browser will parse it, and must stay on this origin: `//host`,
 * `/\host`, `https://…` and tricks with tabs or newlines (removed by the URL parser) fall back to
 * /account, so the parameter cannot send users elsewhere.
 */
export function nextPath(value: unknown): string {
	if (typeof value !== "string" || !value.startsWith("/") || /[\p{Cc}\\]/u.test(value)) {
		return "/account";
	}
	try {
		const url = new URL(value, base);
		return url.origin === base ? `${url.pathname}${url.search}${url.hash}` : "/account";
	} catch {
		return "/account";
	}
}

/** `path` with `next` carried over, unless it is the default. */
export function withNext(path: string, next: string): string {
	return next === "/account"
		? path
		: `${path}${path.includes("?") ? "&" : "?"}next=${encodeURIComponent(next)}`;
}
