import type { FastifyInstance } from "fastify";
import type { z } from "zod";

// A job: a named queue, the shape of its data and what runs it. Definitions live in
// src/jobs/handlers/ (one per file, exported as `job`) and are sent with `app.jobs.send()`.

export type JobContext = {
	readonly app: FastifyInstance;
	readonly id: string;
	/** 0 on the first attempt, then 1, 2… on retries. */
	readonly retryCount: number;
	/** Aborted when the job expires or the app shuts down; pass it to slow calls. */
	readonly signal: AbortSignal;
};

export type JobDefinition<Schema extends z.ZodType = z.ZodType> = {
	/** Queue name: letters, digits, `-` and `_`. */
	readonly name: string;
	/** Validates the data when the job is sent and again when it runs. */
	readonly data: Schema;
	/** Throwing fails the attempt; the job is retried until `retryLimit`. */
	readonly handler: (data: z.output<Schema>, context: JobContext) => Promise<void>;
	/** Retries after a failed attempt (default 3), with exponential backoff. */
	readonly retryLimit?: number;
	/** Seconds before the first retry (default 30). */
	readonly retryDelaySeconds?: number;
	/** Seconds an attempt may run before it fails (default 900). */
	readonly expireInSeconds?: number;
	/** Sends the job on a cron schedule; removing it removes the schedule. */
	readonly schedule?: {
		/** Five-field cron expression, e.g. `0 3 * * *` (03:00 every day). */
		readonly cron: string;
		readonly data: z.input<Schema>;
		/** IANA time zone of the expression (default UTC). */
		readonly tz?: string;
	};
};

/** Declares a job; types the handler's data from the schema. */
export function defineJob<Schema extends z.ZodType>(
	definition: JobDefinition<Schema>,
): JobDefinition<Schema> {
	return definition;
}
