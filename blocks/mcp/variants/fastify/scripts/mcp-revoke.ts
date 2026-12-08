import { eq } from "drizzle-orm";
import { createDatabase } from "../src/db/client.ts";
import { user } from "../src/db/schema/auth.ts";
import {
	mcpAccess,
	oauthAccessToken,
	oauthConsent,
	oauthRefreshToken,
} from "../src/db/schema/mcp.ts";
import { loadEnv } from "../src/env/load.ts";

// Disconnects a user's MCP clients at once and for good: `pnpm mcp:revoke <email>`.

const email = process.argv[2];
if (email === undefined) {
	console.error("Usage: pnpm mcp:revoke <email>");
	process.exit(1);
}
const { db, pool } = createDatabase(loadEnv().DATABASE_URL);
try {
	const [account] = await db
		.select({ id: user.id })
		.from(user)
		.where(eq(user.email, email.toLowerCase()));
	if (account === undefined) {
		console.error(`No user with the email ${email}.`);
		process.exitCode = 1;
	} else {
		await db.transaction(async (tx) => {
			await tx.delete(mcpAccess).where(eq(mcpAccess.userId, account.id));
			await tx.delete(oauthAccessToken).where(eq(oauthAccessToken.userId, account.id));
			await tx.delete(oauthRefreshToken).where(eq(oauthRefreshToken.userId, account.id));
			await tx.delete(oauthConsent).where(eq(oauthConsent.userId, account.id));
		});
		console.log(`${email} can no longer use MCP clients.`);
	}
} finally {
	await pool.end();
}
