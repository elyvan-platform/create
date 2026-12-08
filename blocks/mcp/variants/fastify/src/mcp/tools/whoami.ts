import { z } from "zod";
import { defineTool } from "../tool.ts";

// Example tool: it reads nothing but the caller. Copy it to add a tool; delete it when you have one.
export const tool = defineTool({
	name: "whoami",
	title: "Who am I",
	description:
		"Returns the account and the client this connection acts for, and the scopes it was granted. Reads nothing else.",
	input: z.strictObject({}),
	annotations: {
		readOnlyHint: true,
		destructiveHint: false,
		idempotentHint: true,
		openWorldHint: false,
	},
	run: async (_input, { principal }) => ({
		userId: principal.userId,
		clientId: principal.clientId,
		clientName: principal.clientName,
		scopes: principal.scopes,
	}),
});
