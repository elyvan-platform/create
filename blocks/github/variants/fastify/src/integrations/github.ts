import type { Env } from "../env/index.ts";

// GitHub REST API (https://docs.github.com/rest). `request` covers any endpoint; add typed helpers
// like `createIssue` for the calls the app makes. Inbound events arrive at
// POST /integrations/github/webhook (src/plugins/github.ts), which verifies their signature.

export class GitHubError extends Error {
	readonly status: number | null;

	constructor(message: string, status: number | null = null) {
		super(message);
		this.name = "GitHubError";
		this.status = status;
	}
}

export type GitHub = {
	request<T = unknown>(method: string, path: string, body?: unknown): Promise<T>;
	createIssue(
		repository: string,
		issue: { readonly title: string; readonly body?: string; readonly labels?: readonly string[] },
	): Promise<{ readonly number: number; readonly url: string }>;
};

const repositoryPattern = /^[\w.-]+\/[\w.-]+$/;

export function createGitHub(env: Env): GitHub {
	const request = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
		const response = await fetch(new URL(path, `${env.GITHUB_API_URL}/`), {
			method,
			signal: AbortSignal.timeout(30_000),
			headers: {
				accept: "application/vnd.github+json",
				authorization: `Bearer ${env.GITHUB_TOKEN}`,
				"x-github-api-version": "2022-11-28",
				...(body === undefined ? {} : { "content-type": "application/json" }),
			},
			...(body === undefined ? {} : { body: JSON.stringify(body) }),
		});
		if (!response.ok) {
			throw new GitHubError(
				`GitHub ${method} ${path} answered ${response.status}: ${(await response.text()).slice(0, 500)}`,
				response.status,
			);
		}
		return (response.status === 204 ? undefined : await response.json()) as T;
	};
	return {
		request,
		async createIssue(repository, issue) {
			if (!repositoryPattern.test(repository)) {
				throw new GitHubError(`"${repository}" is not an owner/name repository.`);
			}
			const created = await request<{ number: number; html_url: string }>(
				"POST",
				`repos/${repository}/issues`,
				issue,
			);
			return { number: created.number, url: created.html_url };
		},
	};
}
