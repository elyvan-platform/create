---
name: jobs
description: "Use when adding or changing background jobs, cron schedules, retries or the job worker in a Fastify API or worker app (pg-boss)."
---

# Background jobs

Execution guide for the `jobs` block (pg-boss on PostgreSQL). `AGENTS.md` keeps precedence.

## Layout

- `src/jobs/handlers/` — one job per file, exported as `job`; loaded when the app is ready.
- `src/jobs/define.ts` — `defineJob()`; `src/jobs/jobs.ts` — `app.jobs` (`send`, `register`,
  `boss`); `src/plugins/jobs.ts` — starts pg-boss and stops it gracefully on shutdown.
- pg-boss keeps its tables in the `pgboss` schema of `DATABASE_URL` and installs or upgrades them
  itself on start. Never add them to `src/db/schema/` or to drizzle-kit migrations.

## Adding a job

```ts
// src/jobs/handlers/send-welcome.ts
import { z } from "zod";
import { defineJob } from "../define.ts";

export const job = defineJob({
  name: "send-welcome",
  data: z.object({ userId: z.string() }),
  handler: async ({ userId }, { app, signal }) => {
    // Look up current state here; the data is a reference, not a snapshot.
  },
});
```

Send it from a route or another job with `await app.jobs.send(job, { userId })`, importing `job`
from the handler file. `send` validates the data and throws on a mismatch.

## Rules

- **Handlers may run more than once.** A retry, or a crash after the work but before completion,
  repeats the attempt. Make them idempotent: check state first, or use unique constraints.
- **Throw to fail.** A thrown error fails the attempt and pg-boss retries it (`retryLimit`,
  default 3, with backoff). Never catch and ignore errors to "complete" a job.
- **Small data.** Send ids and look up the rest in the handler; never send secrets or whole records.
- **Tenants.** A job for a tenant carries the tenant id and filters every query by it, like a route.
- **Schedules** live in the definition (`schedule: { cron, data, tz }`); removing the field removes
  the schedule on the next start. Every instance may register them: pg-boss runs each once.
- **Long work** passes `signal` to slow calls and stays under `expireInSeconds` (default 900).

## Workers

`JOBS_WORKER=true` (default) runs the handlers in the API process. To scale them apart, run the
same image twice: one service with `JOBS_WORKER=false` that only sends, one with `true`.

A `worker` app is a separate service for jobs and schedules of its own. Sending jobs from an API app
to it is not generated: both would need the same database, migrations and job definitions.

## Testing

Integration tests (`src/**/*.integration.ts`, `pnpm test:integration`) need the database. Use a
unique queue name per test (`test-${randomUUID()}`) so parallel test files never take each
other's jobs, and wait for the effect with a deadline instead of fixed sleeps.
