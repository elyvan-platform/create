import { Stack } from "expo-router";
import type { ReactNode } from "react";
import { loadEnv } from "../env/load.ts";
import { publicEnv } from "../env/public.ts";
import { Providers } from "../providers.tsx";

// Validates the environment when the app starts, so a bad configuration fails fast.
loadEnv(publicEnv);

export default function RootLayout(): ReactNode {
	return (
		<Providers>
			<Stack />
		</Providers>
	);
}
