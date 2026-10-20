"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import { requestPasswordReset } from "../../auth/client.ts";

export function ForgotPasswordForm(): ReactNode {
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);
	const [sent, setSent] = useState(false);

	async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		setPending(true);
		setError(null);
		try {
			await requestPasswordReset(String(form.get("email")));
			setSent(true);
		} catch (failure) {
			setError(failure instanceof Error ? failure.message : String(failure));
			setPending(false);
		}
	}

	if (sent) {
		return (
			<p role="status">
				If the address has an account, we sent it a link to choose a new password.
			</p>
		);
	}
	return (
		<form onSubmit={submit}>
			<label>
				Email
				<input name="email" type="email" autoComplete="email" required />
			</label>
			{error === null ? null : <p role="alert">{error}</p>}
			<button type="submit" disabled={pending}>
				Send the link
			</button>
		</form>
	);
}
