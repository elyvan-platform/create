import { eq } from "drizzle-orm";
import { createDatabase } from "../src/db/client.ts";
import { user } from "../src/db/schema/auth.ts";
import { mcpAccess } from "../src/db/schema/mcp.ts";
import { loadEnv } from "../src/env/load.ts";

// Lets a signed-up user connect MCP clients: `pnpm mcp:grant <email>`. Nobody can until then.
// An unverified address is refused: someone else could have signed up with it first.

const args = process.argv.slice(2);
const allowUnverified = args.includes("--allow-unverified");
const email = args.find((argument) => !argument.startsWith("--"));
if (email === undefined) {
	console.error("Usage: pnpm mcp:grant <email> [--allow-unverified]");
	process.exit(1);
}
const { db, pool } = createDatabase(loadEnv().DATABASE_URL);
try {
	const [account] = await db
		.select({ id: user.id, verified: user.emailVerified })
		.from(user)
		.where(eq(user.email, email.toLowerCase()));
	if (account === undefined) {
		console.error(`No user with the email ${email}. Sign up first.`);
		process.exitCode = 1;
	} else if (!account.verified && !allowUnverified) {
		console.error(
			`${email} is not verified. If you know who signed up with it, add --allow-unverified.`,
		);
		process.exitCode = 1;
	} else {
		await db.insert(mcpAccess).values({ userId: account.id }).onConflictDoNothing();
		console.log(`${email} may now connect MCP clients.`);
	}
} finally {
	await pool.end();
}
