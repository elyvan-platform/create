"use client";

import { isServer, type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { createQueryClient } from "../query/client.ts";

type Props = {
	readonly children: ReactNode;
};

let browserClient: QueryClient | undefined;

// One client per request on the server, so users never share a cache; one per browser tab.
function queryClient(): QueryClient {
	if (isServer) {
		return createQueryClient();
	}
	browserClient ??= createQueryClient();
	return browserClient;
}

export function Provider({ children }: Props): ReactNode {
	return <QueryClientProvider client={queryClient()}>{children}</QueryClientProvider>;
}
