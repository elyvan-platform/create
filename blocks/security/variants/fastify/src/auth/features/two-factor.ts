import { twoFactor } from "better-auth/plugins";
import { twoFactor as twoFactorTable } from "../../db/schema/two-factor.ts";
import { appVersion } from "../../version.ts";
import type { AuthFeature } from "../feature.ts";

// Security layer (ADR 0014): TOTP with backup codes. The policy on top of it (mandatory for
// superusers, no trusted devices, step-up) lives in src/plugins/security.ts.

export const feature: AuthFeature = {
	schema: { twoFactor: twoFactorTable },
	plugins: () => [twoFactor({ issuer: appVersion.name })],
};
