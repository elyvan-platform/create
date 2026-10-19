import { eq } from "drizzle-orm";
import { createDatabase } from "../src/db/client.ts";
import { user } from "../src/db/schema/auth.ts";
import { loadEnv } from "../src/env/load.ts";

// Makes an existing user a superuser: `pnpm auth:promote <email>`. The only way to create the
// first superuser; later ones can be promoted by a superuser through /api/auth/admin/set-role.

const email = process.argv[2];
if (email === undefined) {
	console.error("Usage: pnpm auth:promote <email>");
	process.exit(1);
}
const { db, pool } = createDatabase(loadEnv().DATABASE_URL);
try {
	const updated = await db
		.update(user)
		.set({ role: "superuser" })
		.where(eq(user.email, email.toLowerCase()))
		.returning({ id: user.id });
	if (updated.length === 0) {
		console.error(`No user with the email ${email}. Sign up first.`);
		process.exitCode = 1;
	} else {
		console.log(`${email} is now a superuser.`);
	}
} finally {
	await pool.end();
}
