"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useState } from "react";
import { verifyTwoFactor } from "../../../auth/client.ts";

type Props = {
	/** Where to go once signed in (see `nextPath`). */
	readonly next: string;
};

export function TwoFactorForm({ next }: Props): ReactNode {
	const router = useRouter();
	const [kind, setKind] = useState<"totp" | "backup">("totp");
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		setPending(true);
		setError(null);
		try {
			await verifyTwoFactor(String(form.get("code")).trim(), kind);
			router.push(next);
			router.refresh();
		} catch (failure) {
			setError(failure instanceof Error ? failure.message : String(failure));
			setPending(false);
		}
	}

	return (
		<form onSubmit={submit}>
			<label>
				{kind === "totp" ? "Code from your authenticator app" : "Backup code"}
				<input
					name="code"
					autoComplete="one-time-code"
					inputMode={kind === "totp" ? "numeric" : "text"}
					required
				/>
			</label>
			{error === null ? null : <p role="alert">{error}</p>}
			<button type="submit" disabled={pending}>
				Verify
			</button>
			<p>
				<button type="button" onClick={() => setKind(kind === "totp" ? "backup" : "totp")}>
					{kind === "totp" ? "Use a backup code instead" : "Use the authenticator app instead"}
				</button>
			</p>
			<p>
				<Link href="/sign-in">Back to sign in</Link>
			</p>
		</form>
	);
}
