import { focusManager, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { AppState } from "react-native";
import { createQueryClient } from "../query/client.ts";

type Props = {
	readonly children: ReactNode;
};

export function Provider({ children }: Props): ReactNode {
	const [client] = useState(createQueryClient);

	// React Native has no window focus: stale queries refetch when the app returns to the foreground.
	useEffect(() => {
		const subscription = AppState.addEventListener("change", (status) => {
			focusManager.setFocused(status === "active");
		});
		return () => subscription.remove();
	}, []);

	return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
