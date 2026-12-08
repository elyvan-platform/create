import { readdir } from "node:fs/promises";
import type { FastifyInstance } from "fastify";
import type { z } from "zod";

/** Who is calling: the user who consented and the OAuth client they consented to. */
export type McpPrincipal = {
	readonly userId: string;
	/** The registered client: the only verified identity of the agent. */
	readonly clientId: string;
	/** Declared by the client at registration; never verified, so only a label. */
	readonly clientName: string | null;
	readonly scopes: readonly string[];
	readonly tokenId: string;
};

export type ToolContext = {
	readonly principal: McpPrincipal;
	/** The app: `app.db`, `app.env`, `app.log` and what other blocks decorate. */
	readonly app: FastifyInstance;
	/** Cancelled when the client goes away. */
	readonly signal: AbortSignal;
};

/** Hints for the client (MCP tool annotations); they are not enforced. */
export type ToolAnnotations = {
	readonly readOnlyHint: boolean;
	readonly destructiveHint: boolean;
	readonly idempotentHint: boolean;
	readonly openWorldHint: boolean;
};

export type McpTool<Input extends z.ZodObject = z.ZodObject> = {
	/** snake_case, unique: what the model calls. */
	readonly name: string;
	readonly title: string;
	/** What the tool does, when to use it and what it returns: the model reads it. */
	readonly description: string;
	/** Strict object schema: unknown keys are refused before `run`. */
	readonly input: Input;
	readonly annotations: ToolAnnotations;
	/** Returns JSON-serialisable data. Throw `ToolError` for an expected refusal the model may read. */
	readonly run: (input: z.output<Input>, context: ToolContext) => Promise<unknown>;
};

/** Keeps the input type of `run` tied to `input`. */
export function defineTool<Input extends z.ZodObject>(tool: McpTool<Input>): McpTool<Input> {
	return tool;
}

/** An expected refusal: its message reaches the model as a tool error. Never put secrets in it. */
export class ToolError extends Error {
	override readonly name = "ToolError";
}

const toolsDir = new URL("./tools/", import.meta.url);
// One dot only: skips `*.test.ts`, `*.integration.ts` and `*.d.ts`.
const toolFile = /^[^.]+\.(ts|js)$/;
const toolName = /^[a-z][a-z0-9_]{0,63}$/;

function isToolModule(value: unknown): value is { readonly tool: McpTool } {
	return (
		typeof value === "object" &&
		value !== null &&
		"tool" in value &&
		typeof value.tool === "object" &&
		value.tool !== null
	);
}

/** Every module in `src/mcp/tools/`, in file name order. A bad module stops the app from starting. */
export async function loadTools(): Promise<readonly McpTool[]> {
	const files = (await readdir(toolsDir)).filter((file) => toolFile.test(file)).sort();
	const tools: McpTool[] = [];
	for (const file of files) {
		const module: unknown = await import(new URL(file, toolsDir).href);
		if (!isToolModule(module)) {
			throw new Error(`src/mcp/tools/${file} must export an MCP tool named "tool".`);
		}
		const { name } = module.tool;
		if (!toolName.test(name)) {
			throw new Error(`src/mcp/tools/${file}: tool name "${name}" must be snake_case.`);
		}
		if (tools.some((tool) => tool.name === name)) {
			throw new Error(`src/mcp/tools/${file}: another tool is already named "${name}".`);
		}
		tools.push(module.tool);
	}
	return tools;
}
