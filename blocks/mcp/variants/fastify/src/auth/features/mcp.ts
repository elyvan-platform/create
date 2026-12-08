import { randomBytes } from "node:crypto";
import { oauthProvider } from "@better-auth/oauth-provider";
import * as tables from "../../db/schema/mcp.ts";
import {
	hashToken,
	MCP_CONSENT_PAGE,
	MCP_SCOPE,
	MCP_SIGN_IN_PAGE,
	MCP_TOKEN_PREFIX,
	mcpResource,
} from "../../mcp/config.ts";
import type { AuthFeature } from "../feature.ts";

// Better Auth as the OAuth 2.1 authorization server of the MCP endpoint (MCP authorization spec):
// dynamic client registration for Claude and ChatGPT, PKCE S256, tokens bound to the /mcp resource.
export const feature: AuthFeature = {
	schema: {
		oauthClient: tables.oauthClient,
		oauthResource: tables.oauthResource,
		oauthClientResource: tables.oauthClientResource,
		oauthRefreshToken: tables.oauthRefreshToken,
		oauthAccessToken: tables.oauthAccessToken,
		oauthConsent: tables.oauthConsent,
		oauthClientAssertion: tables.oauthClientAssertion,
	},
	plugins: ({ env }) => [
		oauthProvider({
			loginPage: MCP_SIGN_IN_PAGE,
			consentPage: MCP_CONSENT_PAGE,
			// Opaque tokens looked up on every request: revocation is immediate, no signing keys.
			disableJwtPlugin: true,
			resources: [mcpResource(env)],
			clientRegistrationDefaultResources: [mcpResource(env)],
			scopes: [MCP_SCOPE, "offline_access"],
			clientRegistrationDefaultScopes: [MCP_SCOPE, "offline_access"],
			grantTypes: ["authorization_code", "refresh_token"],
			allowDynamicClientRegistration: true,
			allowUnauthenticatedClientRegistration: true,
			// Clients are registered only through the protocol; no user manages them through the API.
			clientPrivileges: () => false,
			resourcePrivileges: () => false,
			generateOpaqueAccessToken: () => randomBytes(32).toString("base64url"),
			prefix: { opaqueAccessToken: MCP_TOKEN_PREFIX },
			storeTokens: { hash: hashToken },
			accessTokenExpiresIn: 3600,
			clientRegistrationDefaultApplicationType: "infer",
		}),
	],
};
