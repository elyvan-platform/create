// Forwards /api/auth/* to the API, so the browser talks to this app's origin only: the session
// cookie is first-party, and server code reads it to call the API on the user's behalf.

/** Hop-by-hop headers, and headers `fetch` sets itself; never forwarded. */
const dropped = new Set([
	"connection",
	"content-length",
	"host",
	"keep-alive",
	"transfer-encoding",
	"upgrade",
]);

/** `fetch` decompresses the body, so the encoding and length of the API's response no longer apply. */
const droppedFromResponse = new Set([...dropped, "content-encoding"]);

/** Sends `request` to the same path under `apiUrl` and returns the API's response unchanged. */
export async function proxyAuth(
	request: Request,
	apiUrl: string,
	fetchImpl: typeof fetch = fetch,
): Promise<Response> {
	const incoming = new URL(request.url);
	const target = new URL(`${incoming.pathname}${incoming.search}`, apiUrl);
	const headers = new Headers();
	for (const [name, value] of request.headers) {
		if (!dropped.has(name)) {
			headers.set(name, value);
		}
	}
	// Better Auth answers with redirects (e.g. after verifying an email); the browser follows them.
	const response = await fetchImpl(target, {
		method: request.method,
		headers,
		redirect: "manual",
		...(request.method === "GET" || request.method === "HEAD"
			? {}
			: { body: await request.arrayBuffer() }),
	});
	const forwarded = new Headers();
	for (const [name, value] of response.headers) {
		if (!droppedFromResponse.has(name) && name !== "set-cookie") {
			forwarded.set(name, value);
		}
	}
	for (const cookie of response.headers.getSetCookie()) {
		forwarded.append("set-cookie", cookie);
	}
	const empty = [204, 205, 304].includes(response.status);
	return new Response(empty ? null : response.body, {
		status: response.status,
		headers: forwarded,
	});
}
