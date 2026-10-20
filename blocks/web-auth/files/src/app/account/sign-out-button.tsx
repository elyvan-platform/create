"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { signOut } from "../../auth/client.ts";

export function SignOutButton(): ReactNode {
	const router = useRouter();
	const [error, setError] = useState<string | null>(null);

	async function click(): Promise<void> {
		setError(null);
		try {
			await signOut();
			router.push("/sign-in");
			router.refresh();
		} catch (failure) {
			setError(failure instanceof Error ? failure.message : String(failure));
		}
	}

	return (
		<>
			<button type="button" onClick={click}>
				Sign out
			</button>
			{error === null ? null : <p role="alert">{error}</p>}
		</>
	);
}
