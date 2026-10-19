import { loadEnv } from "../src/env/load.ts";
import { createStorage } from "../src/storage/storage.ts";

// Creates S3_BUCKET when it does not exist (development and CI). In production, create the bucket
// and a key limited to it with the provider instead.

const env = loadEnv();
const storage = createStorage(env);
try {
	await storage.ensureBucket();
	console.log(`Bucket ${env.S3_BUCKET} is ready.`);
} finally {
	storage.close();
}
