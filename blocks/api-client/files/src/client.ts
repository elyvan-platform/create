import { ApiError } from "./errors.ts";

export type QueryValue = string | number | boolean | null | undefined;

export type ApiClientOptions = {
	/** Base URL of the API, without a trailing slash (e.g. `https://api.example.com`). */
	readonly baseUrl: string;
	/** Headers added to every request, e.g. an `Authorization` header. */
	readonly headers?: () => Record<string, string> | Promise<Record<string, string>>;
	/** Header carrying a generated request id for correlation; `false` disables it. */
	readonly requestIdHeader?: string | false;
	/** Defaults to the global `fetch`. */
	readonly fetch?: typeof fetch;
};

export type RequestOptions<T> = {
	readonly method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
	readonly query?: Readonly<Record<string, QueryValue>>;
	/** Sent as JSON. */
	readonly body?: unknown;
	readonly headers?: Readonly<Record<string, string>>;
	readonly signal?: AbortSignal;
	/** Validates the response body, e.g. `schema.parse` from Zod. */
	readonly parse?: (data: unknown) => T;
};

export type ApiClient = {
	readonly request: <T = unknown>(path: string, options?: RequestOptions<T>) => Promise<T>;
};

function requestId(): string {
	// Correlation only, not security: works on every runtime, including React Native.
	return `req_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function buildUrl(
	baseUrl: string,
	path: string,
	query?: Readonly<Record<string, QueryValue>>,
): string {
	const url = `${baseUrl.replace(/\/+$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
	const params = Object.entries(query ?? {})
		.filter(
			(entry): entry is [string, string | number | boolean] =>
				entry[1] !== undefined && entry[1] !== null,
		)
		.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
	return params.length === 0 ? url : `${url}${url.includes("?") ? "&" : "?"}${params.join("&")}`;
}

async function readBody(response: Response, id: string): Promise<unknown> {
	if (response.status === 204 || response.status === 205) {
		return undefined;
	}
	const text = await response.text();
	if (text === "") {
		return undefined;
	}
	if (!(response.headers.get("content-type") ?? "").includes("json")) {
		return text;
	}
	try {
		return JSON.parse(text);
	} catch (cause) {
		throw new ApiError({
			kind: "parse",
			message: `Invalid JSON from ${response.url || "the API"}.`,
			requestId: id,
			status: response.status,
			body: text,
			cause,
		});
	}
}

/** Creates a client. It never retries on its own: a network error means the outcome is unknown. */
export function createApiClient(options: ApiClientOptions): ApiClient {
	const headerName =
		options.requestIdHeader === undefined ? "x-request-id" : options.requestIdHeader;
	return {
		request: async <T = unknown>(path: string, request: RequestOptions<T> = {}): Promise<T> => {
			const id = requestId();
			const headers: Record<string, string> = {
				accept: "application/json",
				...(await options.headers?.()),
				...request.headers,
			};
			if (headerName !== false) {
				headers[headerName] = id;
			}
			if (request.body !== undefined) {
				headers["content-type"] = "application/json";
			}
			const doFetch = options.fetch ?? fetch;
			let response: Response;
			try {
				response = await doFetch(buildUrl(options.baseUrl, path, request.query), {
					method: request.method ?? "GET",
					headers,
					body: request.body === undefined ? undefined : JSON.stringify(request.body),
					signal: request.signal,
				});
			} catch (cause) {
				throw new ApiError({
					kind: "network",
					message: `No response from ${options.baseUrl}.`,
					requestId: id,
					cause,
				});
			}
			const body = await readBody(response, id);
			if (!response.ok) {
				throw new ApiError({
					kind: "http",
					message: `${request.method ?? "GET"} ${path} failed with ${response.status}.`,
					requestId: id,
					status: response.status,
					body,
				});
			}
			if (request.parse === undefined) {
				// Without `parse` the caller chose the type; with it, the body is validated.
				return body as T;
			}
			try {
				return request.parse(body);
			} catch (cause) {
				throw new ApiError({
					kind: "parse",
					message: `Unexpected response from ${path}.`,
					requestId: id,
					status: response.status,
					body,
					cause,
				});
			}
		},
	};
}
