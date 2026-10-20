import Link from "next/link";
import type { ReactNode } from "react";
import { ResetPasswordForm } from "./reset-password-form.tsx";

type Props = {
	readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ResetPasswordPage({ searchParams }: Props): Promise<ReactNode> {
	// Better Auth redirects here from the emailed link with `token`, or with `error` when it failed.
	const { token } = await searchParams;
	return (
		<main>
			<h1>Choose a new password</h1>
			{typeof token === "string" ? (
				<ResetPasswordForm token={token} />
			) : (
				<p role="alert">
					The reset link is invalid or has expired.{" "}
					<Link href="/forgot-password">Ask for a new one</Link>.
				</p>
			)}
		</main>
	);
}
