import Link from "next/link";
import type { ReactNode } from "react";
import { SignInForm } from "./sign-in-form.tsx";

type Props = {
	readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SignInPage({ searchParams }: Props): Promise<ReactNode> {
	// Better Auth redirects here after an emailed verification link, with `error` when it failed.
	const { verified, error } = await searchParams;
	return (
		<main>
			<h1>Sign in</h1>
			{error !== undefined ? (
				<p role="alert">The verification link is invalid or has expired.</p>
			) : verified !== undefined ? (
				<p role="status">Your email address is verified. You can sign in now.</p>
			) : null}
			<SignInForm />
			<p>
				<Link href="/forgot-password">Forgot your password?</Link>
			</p>
			<p>
				No account yet? <Link href="/sign-up">Sign up</Link>
			</p>
		</main>
	);
}
