---
"@elyvan-platform/cli": minor
---

New `audit` block for Fastify APIs with `auth`: an append-only audit log.

- **Writing events.** `recordAudit(tx, actorOf(request), event)` writes an event in the same
  transaction as the change, so the event and the change succeed or fail together.
- **Who acted.** The actor is the signed-in user, `anonymous`, or a system actor for jobs. The
  request id is recorded, and the client IP only as an HMAC.
- **Sanitising.** Secrets, emails and IP addresses are removed before writing.
- **Reading.** Superusers read the log through `GET /admin/audit-events`, with filters and cursor
  pagination.
