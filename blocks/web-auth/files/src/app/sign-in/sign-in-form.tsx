"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useState } from "react";
import { signIn } from "../../auth/client.ts";
import { withNext } from "../../auth/next.ts";

type Props = {
	/** Where to go once signed in (see `nextPath`). */
	readonly next: string;
};

export function SignInForm({ next }: Props): ReactNode {
	const router = useRouter();
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		setPending(true);
		setError(null);
		try {
			const result = await signIn(String(form.get("email")), String(form.get("password")));
			router.push(result === "two-factor" ? withNext("/sign-in/two-factor", next) : next);
			router.refresh();
		} catch (failure) {
			setError(failure instanceof Error ? failure.message : String(failure));
			setPending(false);
		}
	}

	return (
		<form onSubmit={submit}>
			<label>
				Email
				<input name="email" type="email" autoComplete="email" required />
			</label>
			<label>
				Password
				<input name="password" type="password" autoComplete="current-password" required />
			</label>
			{error === null ? null : <p role="alert">{error}</p>}
			<button type="submit" disabled={pending}>
				Sign in
			</button>
		</form>
	);
}
