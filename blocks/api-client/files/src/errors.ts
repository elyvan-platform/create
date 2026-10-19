/** `network`: no response (outcome unknown); `http`: non-2xx status; `parse`: unreadable body. */
export type ApiErrorKind = "network" | "http" | "parse";

/** Every failure of the client; never swallowed into an empty result. */
export class ApiError extends Error {
	readonly kind: ApiErrorKind;
	/** HTTP status, or `null` when no response arrived. */
	readonly status: number | null;
	/** Parsed response body (JSON or text), when there was one. */
	readonly body: unknown;
	readonly requestId: string;

	constructor(options: {
		readonly kind: ApiErrorKind;
		readonly message: string;
		readonly requestId: string;
		readonly status?: number;
		readonly body?: unknown;
		readonly cause?: unknown;
	}) {
		super(options.message, { cause: options.cause });
		this.name = "ApiError";
		this.kind = options.kind;
		this.status = options.status ?? null;
		this.body = options.body;
		this.requestId = options.requestId;
	}

	/** 401 and 403: the caller must authenticate or lacks permission. */
	get isAuthError(): boolean {
		return this.status === 401 || this.status === 403;
	}
}
