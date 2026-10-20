---
"@elyvan-platform/cli": minor
---

New `jobs` block for Fastify APIs: background jobs and cron schedules stored in PostgreSQL
(pg-boss), with no extra service.

- **Defining jobs.** Each job is declared with `defineJob()` in `src/jobs/handlers/`, with a Zod
  schema for its data, retries with backoff and an optional cron schedule.
- **Sending jobs.** `app.jobs.send()` validates the data before queueing the job.
- **Workers.** `JOBS_WORKER=false` makes an instance only send jobs, so the handlers can run in a
  separate service.

Add it with `elyvan add jobs --app <api>`; it brings `database` if the app lacks it.
