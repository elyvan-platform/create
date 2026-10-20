import type { ReactNode } from "react";
import { TwoFactorForm } from "./two-factor-form.tsx";

export default function TwoFactorPage(): ReactNode {
	return (
		<main>
			<h1>Two-factor authentication</h1>
			<TwoFactorForm />
		</main>
	);
}
