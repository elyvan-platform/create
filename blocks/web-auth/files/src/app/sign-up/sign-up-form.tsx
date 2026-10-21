"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useState } from "react";
import { signUp } from "../../auth/client.ts";

type Props = {
	/** Where to go once signed in (see `nextPath`). */
	readonly next: string;
};

export function SignUpForm({ next }: Props): ReactNode {
	const router = useRouter();
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);
	const [verify, setVerify] = useState(false);

	async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		setPending(true);
		setError(null);
		try {
			const result = await signUp(
				String(form.get("name")),
				String(form.get("email")),
				String(form.get("password")),
				next,
			);
			if (result === "verify-email") {
				setVerify(true);
				return;
			}
			router.push(next);
			router.refresh();
		} catch (failure) {
			setError(failure instanceof Error ? failure.message : String(failure));
			setPending(false);
		}
	}

	if (verify) {
		return (
			<p role="status">Check your inbox: open the link we sent to verify your email address.</p>
		);
	}
	return (
		<form onSubmit={submit}>
			<label>
				Name
				<input name="name" autoComplete="name" required />
			</label>
			<label>
				Email
				<input name="email" type="email" autoComplete="email" required />
			</label>
			<label>
				Password
				<input name="password" type="password" autoComplete="new-password" minLength={8} required />
			</label>
			{error === null ? null : <p role="alert">{error}</p>}
			<button type="submit" disabled={pending}>
				Sign up
			</button>
		</form>
	);
}
