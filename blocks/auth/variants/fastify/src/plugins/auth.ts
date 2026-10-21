import { fromNodeHeaders } from "better-auth/node";
import type { FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import fp from "fastify-plugin";
import { type Auth, createAuth } from "../auth/auth.ts";
import { type Identity, toIdentity } from "../auth/identity.ts";

/** Why a request is refused: the status and the `error` code of the response. */
export type Rejection = { readonly status: number; readonly code: string };

/** Rejects an authenticated request (e.g. MFA required); `null` lets it through. */
export type AuthPolicy = (identity: Identity, request: FastifyRequest) => Promise<Rejection | null>;

/** Rejects a request to a Better Auth route before Better Auth sees it; `path` excludes /api/auth. */
export type AuthRouteGuard = (path: string, request: FastifyRequest) => Promise<Rejection | null>;

declare module "fastify" {
	interface FastifyInstance {
		/** Better Auth; routes under /api/auth. */
		readonly auth: Auth;
		/** Checks run after the session is resolved and before the route's own guards. */
		authPolicies: AuthPolicy[];
		/** Checks run on requests to /api/auth/* before they reach Better Auth. */
		authRouteGuards: AuthRouteGuard[];
		/** Guard: 401 unless the request carries a valid session; sets `request.identity`. */
		readonly authenticate: preHandlerAsyncHookHandler;
		/** Guard (after `authenticate`): 403 unless the caller is a superuser. */
		readonly requireSuperuser: preHandlerAsyncHookHandler;
	}
	interface FastifyRequest {
		/** Set by `app.authenticate`; read it with `identityOf(request)`. */
		identity: Identity | null;
	}
}

/** The caller of a route guarded by `app.authenticate`. */
export function identityOf(request: FastifyRequest): Identity {
	if (request.identity === null) {
		throw new Error("identityOf() needs the app.authenticate guard on the route.");
	}
	return request.identity;
}

function reject(reply: FastifyReply, status: number, code: string): FastifyReply {
	return reply.code(status).send({ error: code });
}

/** Better Auth on Fastify (https://better-auth.com/docs/integrations/fastify) and the guards. */
export const plugin = fp(
	async (app) => {
		const auth = await createAuth({ env: app.env, db: app.db });
		app.decorate("auth", auth);
		app.decorate("authPolicies", []);
		app.decorate("authRouteGuards", []);
		app.decorateRequest("identity", null);

		// The pending second-factor cookie Better Auth sets at sign-in, as a native client returns it.
		const pendingSecondFactor = /^(__Secure-)?[\w-]+\.two_factor=[^;\s]+$/;

		app.route({
			method: ["GET", "POST"],
			url: "/api/auth/*",
			handler: async (request, reply) => {
				const path = new URL(request.url, app.env.AUTH_BASE_URL).pathname.slice("/api/auth".length);
				for (const guard of app.authRouteGuards) {
					const rejection = await guard(path, request);
					if (rejection !== null) {
						return reject(reply, rejection.status, rejection.code);
					}
				}
				const headers = fromNodeHeaders(request.headers);
				// Cookies are dropped from requests that cannot come from a browser page: those with a
				// bearer token (browsers never attach one on their own) and state-changing requests without
				// an Origin or Referer (browsers always send one). Such cookies come from a native app's HTTP
				// stack and would make Better Auth demand an Origin. A request without cookies carries no
				// ambient credentials, so this opens no CSRF path.
				const bearerToken = /^bearer /i.test(headers.get("authorization") ?? "");
				const fromPage = headers.has("origin") || headers.has("referer");
				if (bearerToken || (request.method !== "GET" && !fromPage)) {
					headers.delete("cookie");
				}
				// Native clients finish a sign-in's second factor by returning the pending cookie in
				// X-Two-Factor-Cookie; it becomes the only cookie, from this API's own origin. Browsers
				// cannot send a custom header to another site without CORS, so no other page can.
				const pending = headers.get("x-two-factor-cookie");
				headers.delete("x-two-factor-cookie");
				if (
					pending !== null &&
					path.startsWith("/two-factor/verify-") &&
					pendingSecondFactor.test(pending)
				) {
					headers.set("cookie", pending);
					headers.set("origin", new URL(app.env.AUTH_BASE_URL).origin);
				}
				const response = await auth.handler(
					new Request(new URL(request.url, app.env.AUTH_BASE_URL), {
						method: request.method,
						headers,
						...(request.body === undefined ? {} : { body: JSON.stringify(request.body) }),
					}),
				);
				reply.status(response.status);
				for (const [name, value] of response.headers) {
					if (name !== "set-cookie") {
						reply.header(name, value);
					}
				}
				const cookies = response.headers.getSetCookie();
				if (cookies.length > 0) {
					reply.header("set-cookie", cookies);
				}
				return reply.send(response.body === null ? null : await response.text());
			},
		});

		app.decorate("authenticate", async (request: FastifyRequest, reply: FastifyReply) => {
			const result = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
			if (result === null) {
				return reject(reply, 401, "unauthorized");
			}
			const identity = toIdentity(result);
			for (const policy of app.authPolicies) {
				const rejection = await policy(identity, request);
				if (rejection !== null) {
					return reject(reply, rejection.status, rejection.code);
				}
			}
			request.identity = identity;
		});

		app.decorate("requireSuperuser", async (request: FastifyRequest, reply: FastifyReply) => {
			if (identityOf(request).platformRole !== "superuser") {
				return reject(reply, 403, "forbidden");
			}
		});
	},
	{ name: "auth", dependencies: ["database"] },
);
