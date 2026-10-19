import { readdir } from "node:fs/promises";
import type { BetterAuthPlugin } from "better-auth";
import type { AccessControl, Role } from "better-auth/plugins/access";
import type { Env } from "../env/index.ts";

/** What a module in src/auth/features/ adds to the Better Auth configuration. */
export type AuthFeature = {
	/** Drizzle tables the feature's plugins use, by Better Auth model name. */
	readonly schema?: Readonly<Record<string, unknown>>;
	/** Tenant permissions (`permissions` block), read by the organization plugin. */
	readonly accessControl?: {
		readonly ac: AccessControl;
		readonly roles: Readonly<Record<string, Role>>;
	};
	/** Delivers auth emails (`email` block); without it, the flows that need email are off. */
	readonly emailSender?: (env: Env) => SendEmail;
	/** Better Auth plugins; `context` holds what every feature contributed. */
	readonly plugins?: (context: FeatureContext) => readonly BetterAuthPlugin[];
};

export type SendEmail = (message: {
	readonly to: string;
	readonly subject: string;
	readonly text: string;
}) => Promise<unknown>;

export type FeatureContext = {
	readonly env: Env;
	readonly accessControl: AuthFeature["accessControl"];
	readonly sendEmail: SendEmail | undefined;
};

type FeatureModule = { readonly feature: AuthFeature };

const featuresDir = new URL("./features/", import.meta.url);
// One dot only: skips `*.test.ts` and `*.d.ts`.
const featureFile = /^[^.]+\.(ts|js)$/;

function isFeatureModule(value: unknown): value is FeatureModule {
	return (
		typeof value === "object" &&
		value !== null &&
		"feature" in value &&
		typeof value.feature === "object" &&
		value.feature !== null
	);
}

/** Every module in `src/auth/features/`, in file name order; none when the folder is missing. */
export async function loadFeatures(): Promise<AuthFeature[]> {
	let files: string[];
	try {
		files = (await readdir(featuresDir)).filter((file) => featureFile.test(file)).sort();
	} catch (error) {
		if (error instanceof Error && "code" in error && error.code === "ENOENT") {
			return [];
		}
		throw error;
	}
	const features: AuthFeature[] = [];
	for (const file of files) {
		const module: unknown = await import(new URL(file, featuresDir).href);
		if (!isFeatureModule(module)) {
			throw new Error(`src/auth/features/${file} must export an auth feature named "feature".`);
		}
		features.push(module.feature);
	}
	return features;
}
