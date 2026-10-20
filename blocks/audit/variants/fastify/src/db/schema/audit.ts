import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Audit events, owned by the audit block: append-only, written through src/audit/audit.ts in the
// transaction of the change they record. The app never updates or deletes rows.

export const auditEvent = pgTable(
	"audit_event",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		// Millisecond precision, like a JavaScript Date, so page cursors compare exactly.
		createdAt: timestamp("created_at", { withTimezone: true, precision: 3 }).notNull().defaultNow(),
		/** `user`, `system` (a job, a script) or `anonymous`. */
		actorType: text("actor_type").notNull(),
		/** The user for `user`, the job or script name for `system`, null for `anonymous`. */
		actorId: text("actor_id"),
		/** Dot-separated, past tense: `project.created`, `member.role_changed`. */
		action: text("action").notNull(),
		entityType: text("entity_type").notNull(),
		entityId: text("entity_id"),
		/** The tenant the change belongs to; null for platform-wide changes. */
		tenantId: text("tenant_id"),
		requestId: text("request_id"),
		/** HMAC of the client IP, never the IP itself. */
		ipHash: text("ip_hash"),
		metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
		before: jsonb("before").$type<Record<string, unknown>>(),
		after: jsonb("after").$type<Record<string, unknown>>(),
	},
	(table) => [
		index("audit_event_created_at_idx").on(table.createdAt),
		index("audit_event_tenant_idx").on(table.tenantId, table.createdAt),
		index("audit_event_entity_idx").on(table.entityType, table.entityId),
		index("audit_event_actor_idx").on(table.actorId, table.createdAt),
	],
);
