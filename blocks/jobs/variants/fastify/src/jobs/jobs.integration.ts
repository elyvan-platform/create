import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { buildApp } from "../app.ts";
import { loadEnv } from "../env/load.ts";
import { defineJob } from "./define.ts";

// Jobs against the database from DATABASE_URL. Each test uses its own queue name, so test files
// running in parallel never take each other's jobs.

function queueName(): string {
	return `test-${randomUUID()}`;
}

/** Resolves when `ready()` returns true, polling every 100 ms; rejects after `ms`. */
async function eventually(ready: () => boolean | Promise<boolean>, ms = 15_000): Promise<void> {
	const deadline = Date.now() + ms;
	while (!(await ready())) {
		if (Date.now() > deadline) {
			throw new Error("Timed out waiting for the job.");
		}
		await new Promise((resolve) => setTimeout(resolve, 100));
	}
}

describe("jobs", () => {
	let app: FastifyInstance;

	before(async () => {
		app = await buildApp({ env: loadEnv() });
		await app.ready();
	});

	after(async () => {
		await app.close();
	});

	it("runs a job with its validated data", async () => {
		const received: { to: string }[] = [];
		const job = defineJob({
			name: queueName(),
			data: z.object({ to: z.email() }),
			handler: async (data) => {
				received.push(data);
			},
		});
		await app.jobs.register(job);
		const id = await app.jobs.send(job, { to: "ada@example.com" });
		assert.equal(typeof id, "string");
		await eventually(() => received.length === 1);
		assert.deepEqual(received, [{ to: "ada@example.com" }]);
	});

	it("queues the data as sent and transforms it only when the job runs", async () => {
		const received: number[] = [];
		const job = defineJob({
			name: queueName(),
			data: z.object({ word: z.string().transform((word) => word.length) }),
			handler: async ({ word }) => {
				received.push(word);
			},
		});
		await app.jobs.register(job);
		const id = await app.jobs.send(job, { word: "four" });
		assert.deepEqual((await app.jobs.boss.getJobById(job.name, id))?.data, { word: "four" });
		await eventually(() => received.length === 1);
		assert.deepEqual(received, [4]);
	});

	it("refuses to send data that does not match the schema", async () => {
		const job = defineJob({
			name: queueName(),
			data: z.object({ count: z.number().int() }),
			handler: async () => {},
		});
		await assert.rejects(app.jobs.send(job, { count: "three" as unknown as number }), z.ZodError);
	});

	it("retries a failed attempt", async () => {
		const attempts: number[] = [];
		const job = defineJob({
			name: queueName(),
			data: z.object({}),
			retryDelaySeconds: 1,
			handler: async (_data, { retryCount }) => {
				attempts.push(retryCount);
				if (retryCount === 0) {
					throw new Error("first attempt fails");
				}
			},
		});
		await app.jobs.register(job);
		const id = await app.jobs.send(job, {});
		await eventually(async () => {
			const stored = await app.jobs.boss.getJobById(job.name, id);
			return stored?.state === "completed";
		}, 30_000);
		assert.deepEqual(attempts, [0, 1]);
	});

	it("delays a job sent with startAfter", async () => {
		let ran = false;
		const job = defineJob({
			name: queueName(),
			data: z.object({}),
			handler: async () => {
				ran = true;
			},
		});
		await app.jobs.register(job);
		const id = await app.jobs.send(job, {}, { startAfter: 3600 });
		await new Promise((resolve) => setTimeout(resolve, 3000));
		assert.equal(ran, false);
		assert.equal((await app.jobs.boss.getJobById(job.name, id))?.state, "created");
	});

	it("keeps the schedule in step with the definition", async () => {
		const name = queueName();
		const scheduled = defineJob({
			name,
			data: z.object({ report: z.string() }),
			schedule: { cron: "0 3 * * *", data: { report: "daily" }, tz: "Europe/Lisbon" },
			handler: async () => {},
		});
		await app.jobs.register(scheduled);
		const [schedule] = await app.jobs.boss.getSchedules(name);
		assert.equal(schedule?.cron, "0 3 * * *");
		assert.deepEqual(schedule?.data, { report: "daily" });

		await app.jobs.register(defineJob({ name, data: scheduled.data, handler: async () => {} }));
		assert.deepEqual(await app.jobs.boss.getSchedules(name), []);
	});

	it("only sends jobs when JOBS_WORKER is false", async () => {
		const sender = await buildApp({ env: { ...loadEnv(), JOBS_WORKER: false } });
		await sender.ready();
		try {
			let ran = false;
			const job = defineJob({
				name: queueName(),
				data: z.object({}),
				handler: async () => {
					ran = true;
				},
			});
			await sender.jobs.register(job);
			const id = await sender.jobs.send(job, {});
			await new Promise((resolve) => setTimeout(resolve, 3000));
			assert.equal(ran, false);
			const stored = await sender.jobs.boss.getJobById(job.name, id);
			assert.equal(stored?.state, "created");
		} finally {
			await sender.close();
		}
	});
});
