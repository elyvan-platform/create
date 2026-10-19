import { createHmac, timingSafeEqual } from "node:crypto";
import fp from "fastify-plugin";
import { createGitHub, type GitHub } from "../integrations/github.ts";

/** A webhook delivery: the event name (`x-github-event`), its id and the parsed payload. */
export type GitHubEvent = { readonly name: string; readonly id: string; readonly payload: unknown };
export type GitHubEventHandler = (event: GitHubEvent) => Promise<void>;

declare module "fastify" {
	interface FastifyInstance {
		/** The API client, and `onEvent` to handle webhook deliveries of one event name. */
		readonly github: GitHub & { onEvent(name: string, handler: GitHubEventHandler): void };
	}
}

function validSignature(body: string, header: string | undefined, secret: string): boolean {
	if (header === undefined || !header.startsWith("sha256=")) {
		return false;
	}
	const expected = Buffer.from(`sha256=${createHmac("sha256", secret).update(body).digest("hex")}`);
	const received = Buffer.from(header);
	return expected.length === received.length && timingSafeEqual(expected, received);
}

/**
 * The client and the webhook. Each delivery must carry `x-hub-signature-256`, the HMAC of the raw
 * body with GITHUB_WEBHOOK_SECRET; anything else gets 401. Verified deliveries get 202 even when a
 * handler fails (failures are logged); GitHub shows them in the webhook's delivery log.
 */
export const plugin = fp(
	async (app) => {
		const handlers = new Map<string, GitHubEventHandler[]>();
		app.decorate("github", {
			...createGitHub(app.env),
			onEvent: (name: string, handler: GitHubEventHandler) => {
				handlers.set(name, [...(handlers.get(name) ?? []), handler]);
			},
		});

		// Encapsulated, so the raw-body parser applies to the webhook only.
		await app.register(async (scope) => {
			scope.addContentTypeParser(
				"application/json",
				{ parseAs: "string" },
				(_request, body, done) => {
					done(null, body);
				},
			);
			scope.post("/integrations/github/webhook", async (request, reply) => {
				const body = typeof request.body === "string" ? request.body : "";
				const signature = request.headers["x-hub-signature-256"];
				if (
					!validSignature(
						body,
						Array.isArray(signature) ? signature[0] : signature,
						app.env.GITHUB_WEBHOOK_SECRET,
					)
				) {
					return reply.code(401).send({ error: "unauthorized" });
				}
				const name = String(request.headers["x-github-event"] ?? "");
				const id = String(request.headers["x-github-delivery"] ?? "");
				let payload: unknown;
				try {
					payload = JSON.parse(body);
				} catch {
					return reply.code(400).send({ error: "invalid_request" });
				}
				for (const handler of handlers.get(name) ?? []) {
					try {
						await handler({ name, id, payload });
					} catch (error) {
						request.log.error({ err: error, event: name, delivery: id }, "GitHub handler failed");
					}
				}
				return reply.code(202).send({ ok: true });
			});
		});
	},
	{ name: "github" },
);
