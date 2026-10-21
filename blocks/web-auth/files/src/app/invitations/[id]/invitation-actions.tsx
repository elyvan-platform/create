"use client";

import Link from "next/link";
import { type ReactNode, useState } from "react";
import { acceptInvitation, rejectInvitation } from "../../../auth/client.ts";

type Props = {
	readonly id: string;
	readonly tenant: string;
};

export function InvitationActions({ id, tenant }: Props): ReactNode {
	const [outcome, setOutcome] = useState<"accepted" | "declined" | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function answer(accept: boolean): Promise<void> {
		setPending(true);
		setError(null);
		try {
			await (accept ? acceptInvitation(id) : rejectInvitation(id));
			setOutcome(accept ? "accepted" : "declined");
		} catch (failure) {
			setError(failure instanceof Error ? failure.message : String(failure));
		}
		setPending(false);
	}

	if (outcome !== null) {
		return (
			<p role="status">
				{outcome === "accepted" ? `You joined ${tenant}.` : "You declined the invitation."}{" "}
				<Link href="/account">Go to your account</Link>
			</p>
		);
	}
	return (
		<>
			{error === null ? null : <p role="alert">{error}</p>}
			<button type="button" onClick={() => answer(true)} disabled={pending}>
				Accept
			</button>{" "}
			<button type="button" onClick={() => answer(false)} disabled={pending}>
				Decline
			</button>
		</>
	);
}
