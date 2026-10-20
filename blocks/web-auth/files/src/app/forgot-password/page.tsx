import Link from "next/link";
import type { ReactNode } from "react";
import { ForgotPasswordForm } from "./forgot-password-form.tsx";

export default function ForgotPasswordPage(): ReactNode {
	return (
		<main>
			<h1>Reset your password</h1>
			<ForgotPasswordForm />
			<p>
				<Link href="/sign-in">Back to sign in</Link>
			</p>
		</main>
	);
}
