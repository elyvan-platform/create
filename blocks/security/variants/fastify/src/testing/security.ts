import { createHmac } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { authCall, type TestUser } from "./auth.ts";

// Helpers for the security integration tests.

const base32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function decodeBase32(text: string): Buffer {
	const bits = [...text.replace(/=+$/, "")]
		.map((char) => base32.indexOf(char.toUpperCase()).toString(2).padStart(5, "0"))
		.join("");
	const bytes: number[] = [];
	for (let offset = 0; offset + 8 <= bits.length; offset += 8) {
		bytes.push(Number.parseInt(bits.slice(offset, offset + 8), 2));
	}
	return Buffer.from(bytes);
}

/** The current TOTP code (RFC 6238: SHA-1, 6 digits, 30 s) for a base32 secret. */
export function totp(secret: string): string {
	const counter = Buffer.alloc(8);
	counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
	const hash = createHmac("sha1", decodeBase32(secret)).update(counter).digest();
	const offset = (hash.at(-1) ?? 0) & 0x0f;
	return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

export type EnrolledUser = TestUser & {
	readonly secret: string;
	readonly backupCodes: readonly string[];
};

/** Enrols TOTP for a user; the returned token is the session issued after enrolment. */
export async function enrol(app: FastifyInstance, account: TestUser): Promise<EnrolledUser> {
	const enable = await authCall(app, "/two-factor/enable", {
		body: { password: account.password },
		token: account.token,
	});
	if (enable.statusCode !== 200) {
		throw new Error(`Enabling two-factor failed (${enable.statusCode}): ${enable.body}`);
	}
	const { totpURI, backupCodes } = enable.json<{ totpURI: string; backupCodes: string[] }>();
	const secret = new URL(totpURI).searchParams.get("secret") ?? "";
	const verify = await authCall(app, "/two-factor/verify-totp", {
		body: { code: totp(secret) },
		token: account.token,
	});
	const token = verify.headers["set-auth-token"];
	if (verify.statusCode !== 200 || typeof token !== "string") {
		throw new Error(`Confirming two-factor failed (${verify.statusCode}): ${verify.body}`);
	}
	return { ...account, token, secret, backupCodes };
}
