import type { AuthFeature } from "../feature.ts";
import { ac, roles } from "../permissions.ts";

// Permissions layer (ADR 0014): the organization plugin uses the roles in src/auth/permissions.ts.

export const feature: AuthFeature = {
	accessControl: { ac, roles },
};
