import type { FastifyInstance } from "fastify";

// Reads the development inbox (Mailpit, MAILPIT_URL) in integration tests.

export type ReceivedEmail = { readonly subject: string; readonly text: string };

/** The latest email sent to `to`; fails when none arrives within a few seconds. */
export async function latestEmailTo(app: FastifyInstance, to: string): Promise<ReceivedEmail> {
	const query = new URLSearchParams({ query: `to:"${to}"`, limit: "1" });
	for (let attempt = 0; attempt < 20; attempt += 1) {
		const search = await fetch(new URL(`/api/v1/search?${query}`, app.env.MAILPIT_URL));
		const { messages } = (await search.json()) as { messages: { ID: string }[] };
		const id = messages[0]?.ID;
		if (id !== undefined) {
			const message = await fetch(new URL(`/api/v1/message/${id}`, app.env.MAILPIT_URL));
			const { Subject, Text } = (await message.json()) as { Subject: string; Text: string };
			return { subject: Subject, text: Text };
		}
		await new Promise((resolve) => setTimeout(resolve, 100));
	}
	throw new Error(`No email to ${to} arrived in ${app.env.MAILPIT_URL}.`);
}
