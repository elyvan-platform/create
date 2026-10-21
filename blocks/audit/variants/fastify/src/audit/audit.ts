import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import type { FastifyRequest } from "fastify";
import type { Database } from "../db/client.ts";
import { auditEvent } from "../db/schema/audit.ts";

// Who did what, written by the code that makes the change, inside its transaction: if the change
// rolls back so does its event, and if the event cannot be written the change fails. Values are
// sanitised: secrets, emails and IP addresses never reach the table.

export type AuditActor = {
	readonly type: "user" | "system" | "anonymous";
	readonly id: string | null;
	readonly requestId: string | null;
	readonly ipHash: string | null;
};

export type AuditEventInput = {
	/** Dot-separated, past tense: `project.created`, `member.role_changed`. */
	readonly action: string;
	readonly entityType: string;
	readonly entityId?: string | null;
	/** The tenant of the change (`tenantOf(request).id`); omit for platform-wide changes. */
	readonly tenantId?: string | null;
	readonly metadata?: Record<string, unknown>;
	/** The changed fields before and after, not whole records. */
	readonly before?: Record<string, unknown> | null;
	readonly after?: Record<string, unknown> | null;
};

/** The database or a transaction of it (`db.transaction(async (tx) => …)`). */
export type AuditWriter = Pick<Database, "insert">;

/** The caller of a request: the signed-in user after `app.authenticate`, else anonymous. */
export function actorOf(request: FastifyRequest): AuditActor {
	return requestActor(request, request.identity?.userId ?? null);
}

/** A request made by `userId` (`null`: anonymous), with its request id and hashed IP. */
export function requestActor(request: FastifyRequest, userId: string | null): AuditActor {
	return {
		type: userId === null ? "anonymous" : "user",
		id: userId,
		requestId: request.id,
		ipHash: createHmac("sha256", request.server.env.AUTH_SECRET)
			.update(`audit-ip:${request.ip}`)
			.digest("base64url"),
	};
}

/** Work started by the system itself, e.g. a job (`systemActor("jobs:send-digest")`). */
export function systemActor(name: string): AuditActor {
	return { type: "system", id: name, requestId: null, ipHash: null };
}

const secretKey =
	/password|passwd|token|secret|authorization|cookie|api[-_]?key|otp|backup[-_]?code/i;
const personalKey = /e-?mail|phone|ip[-_]?address|^ip$/i;
const emailValue = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const ipv4Value = /\b(?:\d{1,3}\.){3}\d{1,3}\b/;
/** Splits text into the words an IPv6 address can be (`[2001:db8::1]:443` gives `2001:db8::1`). */
const separators = /[\s,;()[\]{}"'<>=/]+/;

function containsIp(value: string): boolean {
	return ipv4Value.test(value) || value.split(separators).some((word) => isIP(word) !== 0);
}

/** Drops secret and personal fields, and strings that look like emails or IP addresses. */
export function sanitize(value: unknown, depth = 0): unknown {
	if (depth > 8) {
		return undefined;
	}
	if (typeof value === "string") {
		return emailValue.test(value) || containsIp(value) ? undefined : value.slice(0, 2000);
	}
	if (Array.isArray(value)) {
		return value
			.slice(0, 100)
			.map((item) => sanitize(item, depth + 1))
			.filter((item) => item !== undefined);
	}
	if (value instanceof Date) {
		return value.toISOString();
	}
	if (typeof value === "object" && value !== null) {
		return Object.fromEntries(
			Object.entries(value).flatMap(([key, item]) => {
				if (secretKey.test(key) || personalKey.test(key)) {
					return [];
				}
				const safe = sanitize(item, depth + 1);
				return safe === undefined ? [] : [[key, safe]];
			}),
		);
	}
	return typeof value === "number" || typeof value === "boolean" || value === null
		? value
		: undefined;
}

/** An id is kept only when `sanitize()` keeps it: never an email or an IP address. */
function id(value: string | null | undefined): string | null {
	const safe = value == null ? undefined : sanitize(value);
	return typeof safe === "string" ? safe : null;
}

function record(value: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
	return value == null ? null : (sanitize(value) as Record<string, unknown>);
}

/** Writes one event through `writer`; pass the transaction of the change. Never swallows errors. */
export async function recordAudit(
	writer: AuditWriter,
	actor: AuditActor,
	event: AuditEventInput,
): Promise<void> {
	await writer.insert(auditEvent).values({
		actorType: actor.type,
		actorId: id(actor.id),
		action: event.action,
		entityType: event.entityType,
		entityId: id(event.entityId),
		tenantId: id(event.tenantId),
		requestId: actor.requestId,
		ipHash: actor.ipHash,
		metadata: record(event.metadata) ?? {},
		before: record(event.before),
		after: record(event.after),
	});
}
