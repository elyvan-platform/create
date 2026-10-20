import type { ReactNode } from "react";
import { requireIdentity } from "../../auth/server.ts";
import { SignOutButton } from "./sign-out-button.tsx";

export const dynamic = "force-dynamic";

export default async function AccountPage(): Promise<ReactNode> {
	const identity = await requireIdentity();
	return (
		<main>
			<h1>Account</h1>
			<p>
				Signed in as {identity.name} ({identity.email}).
			</p>
			<SignOutButton />
		</main>
	);
}
