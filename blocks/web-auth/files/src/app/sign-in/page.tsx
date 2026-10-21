import Link from "next/link";
import type { ReactNode } from "react";
import { nextPath, withNext } from "../../auth/next.ts";
import { SignInForm } from "./sign-in-form.tsx";

type Props = {
	readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SignInPage({ searchParams }: Props): Promise<ReactNode> {
	// Better Auth redirects here after an emailed verification link, with `error` when it failed.
	const { verified, error, next: nextParam } = await searchParams;
	const next = nextPath(nextParam);
	return (
		<main>
			<h1>Sign in</h1>
			{error !== undefined ? (
				<p role="alert">The verification link is invalid or has expired.</p>
			) : verified !== undefined ? (
				<p role="status">Your email address is verified. You can sign in now.</p>
			) : null}
			<SignInForm next={next} />
			<p>
				<Link href="/forgot-password">Forgot your password?</Link>
			</p>
			<p>
				No account yet? <Link href={withNext("/sign-up", next)}>Sign up</Link>
			</p>
		</main>
	);
}
