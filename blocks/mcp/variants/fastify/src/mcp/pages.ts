import { randomBytes } from "node:crypto";
import { MCP_SCOPE } from "./config.ts";

// The pages of the OAuth flow, served by the API itself (it has no web app of its own). Plain
// HTML with one inline script allowed by a nonce; the CSP blocks everything else.

const escapeHtml = (value: string) =>
	value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;");

const scopeText: Record<string, string> = {
	[MCP_SCOPE]: "Use the tools of this server on your behalf",
	offline_access: "Stay connected without asking you again (refresh tokens)",
};

export type OAuthPage = { readonly html: string; readonly csp: string };

type PageInput = {
	/** The signed authorization query, already verified. */
	readonly query: string;
	readonly appName: string;
	readonly clientName: string;
	readonly redirectUri: string;
};

const script = `
const form = document.querySelector("form");
const error = document.querySelector("#error");
const totp = document.querySelector("#totp");
form.addEventListener("submit", async (event) => {
	event.preventDefault();
	const data = Object.fromEntries(new FormData(form, event.submitter));
	const second = !totp.hidden;
	const body = "accept" in data
		? { accept: data.accept === "true", oauth_query: data.oauth_query }
		: second
			? { code: data.code, oauth_query: data.oauth_query }
			: { email: data.email, password: data.password, oauth_query: data.oauth_query };
	error.textContent = "";
	for (const button of form.querySelectorAll("button")) button.disabled = true;
	try {
		const response = await fetch(second ? "/api/auth/two-factor/verify-totp" : form.dataset.action, {
			method: "POST",
			credentials: "same-origin",
			headers: { "content-type": "application/json", accept: "application/json" },
			body: JSON.stringify(body),
		});
		const result = await response.json().catch(() => ({}));
		if (response.ok && typeof result.url === "string") {
			window.location.assign(result.url);
			return;
		}
		if (response.ok && result.twoFactorRedirect === true) {
			totp.hidden = false;
			for (const input of form.querySelectorAll("[data-password]")) input.hidden = true;
			return;
		}
		error.textContent = response.status === 401
			? "Wrong email, password or code."
			: response.status === 403
				? "This account cannot do that here."
				: "Something went wrong. Start again from your MCP client.";
	} catch {
		error.textContent = "The server could not be reached. Try again.";
	} finally {
		for (const button of form.querySelectorAll("button")) button.disabled = false;
	}
});`;

function page(title: string, action: string, body: string, query: string): OAuthPage {
	const nonce = randomBytes(18).toString("base64");
	return {
		csp: `default-src 'none'; script-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
		html: `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<main>
<h1>${escapeHtml(title)}</h1>
<form data-action="${action}">
<input type="hidden" name="oauth_query" value="${escapeHtml(query)}">
${body}
<p id="error" role="alert"></p>
</form>
</main>
<script nonce="${nonce}">${script}</script></html>`,
	};
}

const destination = (redirectUri: string) => {
	const url = new URL(redirectUri);
	const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
	return `<p>After this step you go back to <strong>${escapeHtml(url.host)}</strong>${
		local ? " — <strong>a program on this computer</strong>. Continue only if you started it." : "."
	}</p>`;
};

export function signInPage({ query, appName, clientName, redirectUri }: PageInput): OAuthPage {
	return page(
		`Sign in to ${appName}`,
		"/api/auth/sign-in/email",
		`<p><strong>${escapeHtml(clientName)}</strong> asks to connect to your account.</p>
${destination(redirectUri)}
<p data-password><label>Email <input type="email" name="email" autocomplete="username" required></label></p>
<p data-password><label>Password <input type="password" name="password" autocomplete="current-password" required></label></p>
<p id="totp" hidden><label>Authentication code <input name="code" inputmode="numeric" autocomplete="one-time-code"></label></p>
<button>Continue</button>`,
		query,
	);
}

export function consentPage(
	{ query, appName, clientName, redirectUri }: PageInput,
	allowed: boolean,
): OAuthPage {
	const scopes = new URLSearchParams(query).get("scope")?.split(" ").filter(Boolean) ?? [];
	const body = allowed
		? `<p><strong>${escapeHtml(clientName)}</strong> asks to:</p>
<ul>${scopes.map((scope) => `<li>${escapeHtml(scopeText[scope] ?? scope)} (<code>${escapeHtml(scope)}</code>)</li>`).join("")}</ul>
${destination(redirectUri)}
<p>The client name is chosen by the client itself. Allow only a client you just connected.</p>
<button name="accept" value="false">Deny</button>
<button name="accept" value="true">Allow</button>`
		: `<p>This account is not allowed to connect MCP clients to ${escapeHtml(appName)}. Ask an administrator.</p>
<button name="accept" value="false">Return to the client</button>`;
	return page(`Connect ${clientName}`, "/api/auth/oauth2/consent", body, query);
}
