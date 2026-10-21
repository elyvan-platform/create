"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useState } from "react";
import { type Enrolment, enableTwoFactor, verifyTwoFactor } from "../../../auth/client.ts";

type Props = {
	/** Where to go once enrolled (see `nextPath`). */
	readonly next: string;
};

export function EnrolForm({ next }: Props): ReactNode {
	const router = useRouter();
	const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function run(action: () => Promise<void>): Promise<void> {
		setPending(true);
		setError(null);
		try {
			await action();
		} catch (failure) {
			setError(failure instanceof Error ? failure.message : String(failure));
		}
		setPending(false);
	}

	function start(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();
		const password = String(new FormData(event.currentTarget).get("password"));
		return run(async () => setEnrolment(await enableTwoFactor(password)));
	}

	function confirm(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();
		const code = String(new FormData(event.currentTarget).get("code")).trim();
		return run(async () => {
			await verifyTwoFactor(code, "totp");
			router.push(next);
			router.refresh();
		});
	}

	const alert = error === null ? null : <p role="alert">{error}</p>;
	if (enrolment === null) {
		return (
			<form onSubmit={start}>
				<label>
					Password
					<input name="password" type="password" autoComplete="current-password" required />
				</label>
				{alert}
				<button type="submit" disabled={pending}>
					Continue
				</button>
			</form>
		);
	}
	const secret = new URL(enrolment.totpURI).searchParams.get("secret") ?? "";
	return (
		<form onSubmit={confirm}>
			<p>
				Add this account to your authenticator app: <a href={enrolment.totpURI}>open the app</a>, or
				enter the key <code>{secret}</code>.
			</p>
			<p>Keep these backup codes somewhere safe. Each one signs you in once if you lose the app:</p>
			<ul>
				{enrolment.backupCodes.map((code) => (
					<li key={code}>
						<code>{code}</code>
					</li>
				))}
			</ul>
			<label>
				Code from the app
				<input name="code" autoComplete="one-time-code" inputMode="numeric" required />
			</label>
			{alert}
			<button type="submit" disabled={pending}>
				Turn on two-factor authentication
			</button>
		</form>
	);
}
