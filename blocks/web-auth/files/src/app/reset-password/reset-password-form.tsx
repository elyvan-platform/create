"use client";

import Link from "next/link";
import { type FormEvent, type ReactNode, useState } from "react";
import { resetPassword } from "../../auth/client.ts";

type Props = {
	readonly token: string;
};

export function ResetPasswordForm({ token }: Props): ReactNode {
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);
	const [done, setDone] = useState(false);

	async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		setPending(true);
		setError(null);
		try {
			await resetPassword(token, String(form.get("password")));
			setDone(true);
		} catch (failure) {
			setError(failure instanceof Error ? failure.message : String(failure));
			setPending(false);
		}
	}

	if (done) {
		return (
			<p role="status">
				Your password has been changed. <Link href="/sign-in">Sign in</Link>
			</p>
		);
	}
	return (
		<form onSubmit={submit}>
			<label>
				New password
				<input name="password" type="password" autoComplete="new-password" minLength={8} required />
			</label>
			{error === null ? null : <p role="alert">{error}</p>}
			<button type="submit" disabled={pending}>
				Change the password
			</button>
		</form>
	);
}
