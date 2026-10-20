import Link from "next/link";
import type { ReactNode } from "react";
import { SignUpForm } from "./sign-up-form.tsx";

export default function SignUpPage(): ReactNode {
	return (
		<main>
			<h1>Sign up</h1>
			<SignUpForm />
			<p>
				Already have an account? <Link href="/sign-in">Sign in</Link>
			</p>
		</main>
	);
}
