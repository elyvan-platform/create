import { z } from "zod";
import { type Env, envSchema } from "./index.ts";

/**
 * Parses and validates the environment. Empty values count as unset, so `NAME=` in `.env` falls
 * back to the default. Throws listing every problem; never returns a partial result.
 */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
	const values = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ""));
	const result = envSchema.safeParse(values);
	if (!result.success) {
		throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`);
	}
	return result.data;
}
