import Link from "next/link";
import type { ReactNode } from "react";
import { nextPath, withNext } from "../../auth/next.ts";
import { SignUpForm } from "./sign-up-form.tsx";

type Props = {
	readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SignUpPage({ searchParams }: Props): Promise<ReactNode> {
	const next = nextPath((await searchParams).next);
	return (
		<main>
			<h1>Sign up</h1>
			<SignUpForm next={next} />
			<p>
				Already have an account? <Link href={withNext("/sign-in", next)}>Sign in</Link>
			</p>
		</main>
	);
}
