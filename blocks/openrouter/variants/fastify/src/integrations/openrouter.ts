import type { z } from "zod";
import type { Env } from "../env/index.ts";
import { appVersion } from "../version.ts";

// OpenRouter chat completions (https://openrouter.ai/docs/api-reference/chat-completion). The model
// is chosen on the server, never by the client. Failures throw `OpenRouterError`; an answer that is
// not what was asked for (empty, or JSON that fails the schema) throws too.

export type ChatMessage = {
	readonly role: "system" | "user" | "assistant";
	readonly content: string;
};

export type ChatOptions = {
	readonly model?: string;
	readonly maxTokens?: number;
	readonly temperature?: number;
	/** Aborts the call after this many milliseconds (default 60 000). */
	readonly timeoutMs?: number;
};

export type ChatResult = {
	readonly content: string;
	readonly model: string;
	readonly usage: { readonly promptTokens: number; readonly completionTokens: number };
};

export class OpenRouterError extends Error {
	readonly status: number | null;

	constructor(message: string, status: number | null = null) {
		super(message);
		this.name = "OpenRouterError";
		this.status = status;
	}
}

export type OpenRouter = {
	chat(messages: readonly ChatMessage[], options?: ChatOptions): Promise<ChatResult>;
	/** Asks for a JSON object and validates it with `schema`. */
	chatJson<T>(
		messages: readonly ChatMessage[],
		schema: z.ZodType<T>,
		options?: ChatOptions,
	): Promise<{ readonly data: T; readonly result: ChatResult }>;
};

type Completion = {
	readonly model?: string;
	readonly choices?: readonly { readonly message?: { readonly content?: string | null } }[];
	readonly usage?: { readonly prompt_tokens?: number; readonly completion_tokens?: number };
};

export function createOpenRouter(env: Env): OpenRouter {
	const complete = async (
		messages: readonly ChatMessage[],
		options: ChatOptions,
		json: boolean,
	): Promise<ChatResult> => {
		let response: Response;
		try {
			response = await fetch(`${env.OPENROUTER_API_URL}/chat/completions`, {
				method: "POST",
				signal: AbortSignal.timeout(options.timeoutMs ?? 60_000),
				headers: {
					"content-type": "application/json",
					authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
					// Attribution shown in the OpenRouter dashboard.
					"x-title": appVersion.name,
				},
				body: JSON.stringify({
					model: options.model ?? env.OPENROUTER_MODEL,
					messages,
					...(options.maxTokens === undefined ? {} : { max_tokens: options.maxTokens }),
					...(options.temperature === undefined ? {} : { temperature: options.temperature }),
					...(json ? { response_format: { type: "json_object" } } : {}),
				}),
			});
		} catch (error) {
			throw new OpenRouterError(
				`OpenRouter request failed: ${error instanceof Error ? error.message : String(error)}`,
			);
		}
		if (!response.ok) {
			throw new OpenRouterError(
				`OpenRouter answered ${response.status}: ${(await response.text()).slice(0, 500)}`,
				response.status,
			);
		}
		const completion = (await response.json()) as Completion;
		const content = completion.choices?.[0]?.message?.content;
		if (typeof content !== "string" || content.trim() === "") {
			throw new OpenRouterError("OpenRouter returned an empty answer.", response.status);
		}
		return {
			content,
			model: completion.model ?? options.model ?? env.OPENROUTER_MODEL,
			usage: {
				promptTokens: completion.usage?.prompt_tokens ?? 0,
				completionTokens: completion.usage?.completion_tokens ?? 0,
			},
		};
	};

	return {
		chat: (messages, options = {}) => complete(messages, options, false),
		async chatJson(messages, schema, options = {}) {
			const result = await complete(messages, options, true);
			const text = result.content
				.trim()
				.replace(/^```(?:json)?\s*/, "")
				.replace(/\s*```$/, "");
			let value: unknown;
			try {
				value = JSON.parse(text);
			} catch {
				throw new OpenRouterError("OpenRouter's answer is not JSON.");
			}
			const parsed = schema.safeParse(value);
			if (!parsed.success) {
				throw new OpenRouterError(
					`OpenRouter's answer does not match the schema: ${parsed.error.message}`,
				);
			}
			return { data: parsed.data, result };
		},
	};
}
