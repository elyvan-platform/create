import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { auditEvent } from "../db/schema/audit.ts";
import { user } from "../db/schema/auth.ts";
import { bearer, promote, signUp, testApp } from "../testing/auth.ts";
import { actorOf, recordAudit, systemActor } from "./audit.ts";

// The audit log against the database: events share the fate of the change they record.

async function eventsFor(app: FastifyInstance, entityId: string) {
	return app.db.select().from(auditEvent).where(eq(auditEvent.entityId, entityId));
}

describe("audit", () => {
	let app: FastifyInstance;

	before(async () => {
		app = await testApp(
			(routes) => {
				routes.post<{ Body: { name: string } }>(
					"/test/rename",
					{ preHandler: [routes.authenticate] },
					async (request) => {
						const userId = request.identity?.userId ?? "";
						await routes.db.transaction(async (tx) => {
							await tx.update(user).set({ name: request.body.name }).where(eq(user.id, userId));
							await recordAudit(tx, actorOf(request), {
								action: "user.renamed",
								entityType: "user",
								entityId: userId,
								after: { name: request.body.name },
							});
						});
						return { ok: true };
					},
				);
				routes.post<{ Body: { entityId: string } }>("/test/anonymous", async (request) => {
					await recordAudit(routes.db, actorOf(request), {
						action: "thing.viewed",
						entityType: "thing",
						entityId: request.body.entityId,
					});
					return { ok: true };
				});
			},
			{ policies: false },
		);
	});

	after(async () => {
		await app.close();
	});

	it("records who changed what, with the request id and a hashed IP", async () => {
		const account = await signUp(app);
		const response = await app.inject({
			method: "POST",
			url: "/test/rename",
			headers: bearer(account.token),
			payload: { name: "Renamed" },
			remoteAddress: "203.0.113.7",
		});
		assert.equal(response.statusCode, 200);
		// With auth events, the user also has sign-up and sign-in events.
		const event = (await eventsFor(app, account.id)).find((row) => row.action === "user.renamed");
		assert.ok(event !== undefined);
		assert.equal(event?.actorType, "user");
		assert.equal(event?.actorId, account.id);
		assert.deepEqual(event?.after, { name: "Renamed" });
		assert.equal(typeof event?.requestId, "string");
		assert.ok(event?.ipHash !== null && event?.ipHash !== undefined);
		assert.ok(!JSON.stringify(event).includes("203.0.113.7"));
	});

	it("records anonymous callers as anonymous", async () => {
		const entityId = randomUUID();
		await app.inject({ method: "POST", url: "/test/anonymous", payload: { entityId } });
		const [event] = await eventsFor(app, entityId);
		assert.equal(event?.actorType, "anonymous");
		assert.equal(event?.actorId, null);
	});

	it("rolls the event back with the change", async () => {
		const entityId = randomUUID();
		await assert.rejects(
			app.db.transaction(async (tx) => {
				await recordAudit(tx, systemActor("test"), {
					action: "thing.created",
					entityType: "thing",
					entityId,
				});
				throw new Error("the change fails after the event");
			}),
		);
		assert.deepEqual(await eventsFor(app, entityId), []);
	});

	it("fails the change when its event cannot be written", async () => {
		const account = await signUp(app);
		await assert.rejects(
			app.db.transaction(async (tx) => {
				await tx.update(user).set({ name: "Never saved" }).where(eq(user.id, account.id));
				await recordAudit(tx, systemActor("test"), {
					action: undefined as unknown as string,
					entityType: "user",
					entityId: account.id,
				});
			}),
		);
		const [row] = await app.db.select().from(user).where(eq(user.id, account.id));
		assert.notEqual(row?.name, "Never saved");
	});

	it("keeps secrets, emails and IP addresses out of the log", async () => {
		const entityId = randomUUID();
		await recordAudit(app.db, systemActor("jobs:test"), {
			action: "thing.updated",
			entityType: "thing",
			entityId,
			metadata: {
				reason: "renewal",
				password: "hunter2",
				apiKey: "sk-123",
				email: "ada@example.com",
				contact: "write to ada@example.com",
				origin: "10.0.0.1",
				peer: "2001:db8::1",
				via: "connected from [fe80::1]:443",
				at: "12:30",
				nested: { sessionToken: "abc", count: 3 },
			},
			before: { plan: "basic" },
			after: { plan: "pro" },
		});
		const [event] = await eventsFor(app, entityId);
		await recordAudit(app.db, systemActor("test"), {
			action: "thing.updated",
			entityType: "thing",
			entityId: "ada@example.com",
			tenantId: "10.0.0.1",
		});
		const [byEmail] = await app.db
			.select()
			.from(auditEvent)
			.where(eq(auditEvent.action, "thing.updated"))
			.orderBy(desc(auditEvent.createdAt))
			.limit(1);
		assert.equal(byEmail?.entityId, null);
		assert.equal(byEmail?.tenantId, null);
		assert.equal(event?.actorType, "system");
		assert.equal(event?.actorId, "jobs:test");
		assert.deepEqual(event?.metadata, { reason: "renewal", at: "12:30", nested: { count: 3 } });
		assert.deepEqual(event?.before, { plan: "basic" });
		assert.deepEqual(event?.after, { plan: "pro" });
	});

	it("lets only superusers read the log, filtered and paginated", async () => {
		const entityId = randomUUID();
		for (const action of ["thing.created", "thing.updated", "thing.deleted"]) {
			await recordAudit(app.db, systemActor("test"), { action, entityType: "thing", entityId });
			// Distinct creation times, so the order does not depend on the random ids.
			await new Promise((resolve) => setTimeout(resolve, 5));
		}
		const member = await signUp(app);
		const refused = await app.inject({
			method: "GET",
			url: `/admin/audit-events?entityId=${entityId}`,
			headers: bearer(member.token),
		});
		assert.equal(refused.statusCode, 403);

		const admin = await signUp(app);
		await promote(app, admin);
		const read = (query: string) =>
			app.inject({
				method: "GET",
				url: `/admin/audit-events?entityId=${entityId}&limit=2${query}`,
				headers: bearer(admin.token),
			});
		const first = await read("");
		assert.equal(first.statusCode, 200);
		const page = first.json<{ events: { action: string }[]; next: string | null }>();
		assert.deepEqual(
			page.events.map((event) => event.action),
			["thing.deleted", "thing.updated"],
		);
		assert.equal(typeof page.next, "string");
		const second = (await read(`&cursor=${page.next}`)).json<{
			events: { action: string }[];
			next: string | null;
		}>();
		assert.deepEqual(
			second.events.map((event) => event.action),
			["thing.created"],
		);
		assert.equal(second.next, null);
		assert.equal((await read("&cursor=not-a-cursor")).statusCode, 400);
		const forged = Buffer.from(`${new Date().toISOString()}|not-a-uuid`).toString("base64url");
		assert.equal((await read(`&cursor=${forged}`)).statusCode, 400);
	});
});
