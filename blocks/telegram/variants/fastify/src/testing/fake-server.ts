import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

// A local HTTP server standing in for a third-party API in integration tests.

export type FakeRequest = {
	readonly method: string;
	readonly url: string;
	readonly headers: IncomingMessage["headers"];
	readonly body: string;
};

export type FakeServer = {
	readonly url: string;
	readonly requests: FakeRequest[];
	close(): Promise<void>;
};

export async function startFakeServer(
	respond: (request: FakeRequest, response: ServerResponse) => void,
): Promise<FakeServer> {
	const requests: FakeRequest[] = [];
	const server = createServer((incoming, response) => {
		let body = "";
		incoming.on("data", (chunk: Buffer) => {
			body += chunk.toString();
		});
		incoming.on("end", () => {
			const request = {
				method: incoming.method ?? "GET",
				url: incoming.url ?? "/",
				headers: incoming.headers,
				body,
			};
			requests.push(request);
			respond(request, response);
		});
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const { port } = server.address() as AddressInfo;
	return {
		url: `http://127.0.0.1:${port}`,
		requests,
		close: () => new Promise((resolve) => server.close(() => resolve())),
	};
}

/** Answers with a JSON body. */
export function json(response: ServerResponse, status: number, body: unknown): void {
	response.writeHead(status, { "content-type": "application/json" });
	response.end(JSON.stringify(body));
}
