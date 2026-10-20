import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getFeatures, getSession } from "../../../auth/server.ts";
import { EnrolForm } from "./enrol-form.tsx";

export const dynamic = "force-dynamic";

export default async function TwoFactorSetupPage(): Promise<ReactNode> {
	const [session, features] = await Promise.all([getSession(), getFeatures()]);
	if (session.status === "signed-out") {
		redirect("/sign-in");
	}
	if (!features.twoFactor) {
		return (
			<main>
				<h1>Two-factor authentication</h1>
				<p>This server does not offer two-factor authentication.</p>
			</main>
		);
	}
	if (session.status === "signed-in" && session.identity.twoFactorEnabled) {
		return (
			<main>
				<h1>Two-factor authentication</h1>
				<p>Two-factor authentication is on for this account.</p>
			</main>
		);
	}
	return (
		<main>
			<h1>Set up two-factor authentication</h1>
			{session.status === "mfa-enrollment-required" ? (
				<p role="status">Your account needs a second factor before you can continue.</p>
			) : null}
			<EnrolForm />
		</main>
	);
}
