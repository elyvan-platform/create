import type { ReactNode } from "react";
import { nextPath } from "../../../auth/next.ts";
import { TwoFactorForm } from "./two-factor-form.tsx";

type Props = {
	readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function TwoFactorPage({ searchParams }: Props): Promise<ReactNode> {
	const next = nextPath((await searchParams).next);
	return (
		<main>
			<h1>Two-factor authentication</h1>
			<TwoFactorForm next={next} />
		</main>
	);
}
