import type { FastifyInstance } from "fastify";
import { PgBoss } from "pg-boss";
import type { z } from "zod";
import type { JobDefinition } from "./define.ts";

// pg-boss keeps jobs in the `pgboss` schema of DATABASE_URL and creates or upgrades that schema
// itself when it starts; the app's own tables stay in drizzle-kit migrations.

export type SendOptions = {
	/** Runs the job no earlier than this date, or this many seconds from now. */
	readonly startAfter?: Date | number;
};

export type Jobs = {
	/** Creates the queue, syncs its schedule and, with JOBS_WORKER, starts working it. */
	readonly register: (definition: JobDefinition) => Promise<void>;
	/** Validates `data` and queues the job; returns its id. */
	readonly send: <Schema extends z.ZodType>(
		definition: JobDefinition<Schema>,
		data: z.input<Schema>,
		options?: SendOptions,
	) => Promise<string>;
	/** pg-boss itself, for what the definitions do not cover (deduplication, job state, stats). */
	readonly boss: PgBoss;
	readonly stop: () => Promise<void>;
};

export async function createJobs(app: FastifyInstance): Promise<Jobs> {
	const boss = new PgBoss({ connectionString: app.env.DATABASE_URL, application_name: "jobs" });
	boss.on("error", (error) => {
		app.log.error({ err: error }, "pg-boss error");
	});
	await boss.start();
	const queues = new Set<string>();

	async function ensureQueue(definition: JobDefinition): Promise<void> {
		if (queues.has(definition.name)) {
			return;
		}
		const options = {
			retryLimit: definition.retryLimit ?? 3,
			retryDelay: definition.retryDelaySeconds ?? 30,
			retryBackoff: true,
			expireInSeconds: definition.expireInSeconds ?? 900,
		};
		if ((await boss.getQueue(definition.name)) === null) {
			await boss.createQueue(definition.name, options);
		} else {
			await boss.updateQueue(definition.name, options);
		}
		queues.add(definition.name);
	}

	return {
		boss,
		register: async (definition) => {
			await ensureQueue(definition);
			if (definition.schedule === undefined) {
				await boss.unschedule(definition.name);
			} else {
				// Checked here, stored as given: the worker parses (and transforms) it when it runs.
				definition.data.parse(definition.schedule.data);
				await boss.schedule(
					definition.name,
					definition.schedule.cron,
					definition.schedule.data as object,
					{
						tz: definition.schedule.tz ?? "UTC",
					},
				);
			}
			if (!app.env.JOBS_WORKER) {
				return;
			}
			await boss.work<unknown>(definition.name, async ([job]) => {
				if (job === undefined) {
					return;
				}
				const log = app.log.child({ job: definition.name, jobId: job.id });
				try {
					await definition.handler(definition.data.parse(job.data), {
						app,
						id: job.id,
						retryCount: job.retryCount,
						signal: job.signal,
					});
				} catch (error) {
					// Rethrown so pg-boss records the failure and retries; never swallowed.
					log.error({ err: error, retryCount: job.retryCount }, "job failed");
					throw error;
				}
			});
		},
		send: async (definition, data, options = {}) => {
			await ensureQueue(definition);
			// Checked here, stored as given: the worker parses (and transforms) it when it runs.
			definition.data.parse(data);
			const id = await boss.send(
				definition.name,
				data as object,
				options.startAfter === undefined ? {} : { startAfter: options.startAfter },
			);
			if (id === null) {
				throw new Error(`pg-boss did not queue the ${definition.name} job.`);
			}
			return id;
		},
		stop: () => boss.stop({ graceful: true, timeout: 30_000 }),
	};
}
