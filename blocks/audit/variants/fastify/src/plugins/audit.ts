import { and, desc, eq, lt, or, type SQL } from "drizzle-orm";
import fp from "fastify-plugin";
import { auditEvent } from "../db/schema/audit.ts";

const filters = ["tenantId", "actorId", "entityType", "entityId", "action"] as const;

type Query = Partial<Record<(typeof filters)[number] | "cursor" | "limit", string>>;

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Opaque cursor: the creation time and id of the last event of the previous page. */
function decodeCursor(cursor: string): { createdAt: Date; id: string } | null {
	const parts = Buffer.from(cursor, "base64url").toString().split("|");
	const [time, id] = parts;
	const createdAt = new Date(time ?? "");
	return parts.length !== 2 ||
		id === undefined ||
		!uuid.test(id) ||
		Number.isNaN(createdAt.getTime())
		? null
		: { createdAt, id };
}

/** `GET /admin/audit-events`: superusers read the log, newest first, filtered and paginated. */
export const plugin = fp(
	async (app) => {
		app.get<{ Querystring: Query }>(
			"/admin/audit-events",
			{ preHandler: [app.authenticate, app.requireSuperuser] },
			async (request, reply) => {
				const query = request.query;
				const limit = Math.min(Math.max(Number(query.limit ?? 50) || 50, 1), 100);
				const conditions: SQL[] = [];
				for (const name of filters) {
					const value = query[name];
					if (value !== undefined && value !== "") {
						conditions.push(eq(auditEvent[name], value));
					}
				}
				if (query.cursor !== undefined) {
					const cursor = decodeCursor(query.cursor);
					if (cursor === null) {
						return reply.code(400).send({ error: "invalid_cursor" });
					}
					const older = or(
						lt(auditEvent.createdAt, cursor.createdAt),
						and(eq(auditEvent.createdAt, cursor.createdAt), lt(auditEvent.id, cursor.id)),
					);
					if (older !== undefined) {
						conditions.push(older);
					}
				}
				const rows = await app.db
					.select()
					.from(auditEvent)
					.where(and(...conditions))
					.orderBy(desc(auditEvent.createdAt), desc(auditEvent.id))
					.limit(limit + 1);
				const events = rows.slice(0, limit);
				const last = events.at(-1);
				return {
					events,
					next:
						rows.length > limit && last !== undefined
							? Buffer.from(`${last.createdAt.toISOString()}|${last.id}`).toString("base64url")
							: null,
				};
			},
		);
	},
	{ name: "audit", dependencies: ["auth"] },
);
