import Link from "next/link";
import type { ReactNode } from "react";
import { getFeatures, requireIdentity } from "../../auth/server.ts";
import { SignOutButton } from "./sign-out-button.tsx";

export const dynamic = "force-dynamic";

export default async function AccountPage(): Promise<ReactNode> {
	const [identity, features] = await Promise.all([requireIdentity(), getFeatures()]);
	return (
		<main>
			<h1>Account</h1>
			<p>
				Signed in as {identity.name} ({identity.email}).
			</p>
			{features.twoFactor ? (
				<p>
					Two-factor authentication: {identity.twoFactorEnabled ? "on" : "off"}.{" "}
					{identity.twoFactorEnabled ? null : <Link href="/account/two-factor">Set it up</Link>}
				</p>
			) : null}
			<SignOutButton />
		</main>
	);
}
