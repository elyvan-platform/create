import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { withNext } from "../../../auth/next.ts";
import { getFeatures, getInvitation, getSession } from "../../../auth/server.ts";
import { InvitationActions } from "./invitation-actions.tsx";

export const dynamic = "force-dynamic";

type Props = {
	readonly params: Promise<{ id: string }>;
};

/** Opened from an invitation email: the recipient signs in, then joins or declines the tenant. */
export default async function InvitationPage({ params }: Props): Promise<ReactNode> {
	const { id } = await params;
	const [session, features] = await Promise.all([getSession(), getFeatures()]);
	if (session.status === "signed-out") {
		redirect(withNext("/sign-in", `/invitations/${encodeURIComponent(id)}`));
	}
	if (session.status === "mfa-enrollment-required") {
		redirect(withNext("/account/two-factor", `/invitations/${encodeURIComponent(id)}`));
	}
	if (!features.tenancy) {
		return (
			<main>
				<h1>Invitation</h1>
				<p>This server does not offer invitations.</p>
			</main>
		);
	}
	const state = await getInvitation(id);
	return (
		<main>
			<h1>Invitation</h1>
			{state.status === "pending" ? (
				<>
					<p>
						{state.invitation.inviterEmail} invited you to join {state.invitation.organizationName}{" "}
						as {state.invitation.role}.
					</p>
					<InvitationActions id={id} tenant={state.invitation.organizationName} />
				</>
			) : (
				<>
					<p role="alert">{state.message}</p>
					<p>
						Signed in as {session.identity.email}. <Link href="/account">Go to your account</Link>
					</p>
				</>
			)}
		</main>
	);
}
