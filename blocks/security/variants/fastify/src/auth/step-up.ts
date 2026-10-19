import type { Auth } from "./auth.ts";

// Step-up: proof of a recent second factor for sensitive actions, on top of authorization (never
// instead of it). Verifying a code with `POST /step-up` records the time against the session, in
// Better Auth's verification table, for `STEP_UP_TTL_SECONDS`; each action sets its own, shorter
// maximum age. Signing out ends the session and with it the step-up.

export const STEP_UP_TTL_SECONDS = 15 * 60;
/** Failed codes a session may send to `POST /step-up` before it is revoked. */
export const STEP_UP_MAX_FAILURES = 5;

type InternalAdapter = Awaited<Auth["$context"]>["internalAdapter"];

const recordKey = (sessionId: string): string => `step-up:${sessionId}`;
const failuresKey = (sessionId: string): string => `step-up-failures:${sessionId}`;

export async function recordStepUp(adapter: InternalAdapter, sessionId: string): Promise<void> {
	await adapter.deleteVerificationByIdentifier(recordKey(sessionId));
	await adapter.deleteVerificationByIdentifier(failuresKey(sessionId));
	await adapter.createVerificationValue({
		identifier: recordKey(sessionId),
		value: new Date().toISOString(),
		expiresAt: new Date(Date.now() + STEP_UP_TTL_SECONDS * 1000),
	});
}

/** Seconds since the session's last step-up; `null` when there is none (or it expired). */
export async function stepUpAge(
	adapter: InternalAdapter,
	sessionId: string,
): Promise<number | null> {
	const record = await adapter.findVerificationValue(recordKey(sessionId));
	if (record === null || record.expiresAt.getTime() <= Date.now()) {
		return null;
	}
	return (Date.now() - new Date(record.value).getTime()) / 1000;
}

/** Counts a failed code; returns the failures so far. */
export async function recordStepUpFailure(
	adapter: InternalAdapter,
	sessionId: string,
): Promise<number> {
	const previous = await adapter.findVerificationValue(failuresKey(sessionId));
	const failures = (previous === null ? 0 : Number(previous.value)) + 1;
	await adapter.deleteVerificationByIdentifier(failuresKey(sessionId));
	await adapter.createVerificationValue({
		identifier: failuresKey(sessionId),
		value: String(failures),
		expiresAt: new Date(Date.now() + STEP_UP_TTL_SECONDS * 1000),
	});
	return failures;
}
