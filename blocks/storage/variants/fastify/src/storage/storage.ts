import {
	CreateBucketCommand,
	DeleteObjectCommand,
	GetObjectCommand,
	HeadBucketCommand,
	NoSuchKey,
	PutObjectCommand,
	S3Client,
	S3ServiceException,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { Env } from "../env/index.ts";

// Object storage on any S3-compatible service: AWS S3, Cloudflare R2, or RustFS in development
// (`docker compose up -d`, then `pnpm storage:setup` creates the bucket). Keys are the app's to
// choose; prefix them with the tenant id when objects belong to a tenant, and never build a key
// from unvalidated client input.

export type StoredObject = { readonly body: Uint8Array; readonly contentType: string | undefined };

export type Storage = {
	put(key: string, body: Uint8Array | string, contentType?: string): Promise<void>;
	/** The object, or `null` when there is no object under `key`. */
	get(key: string): Promise<StoredObject | null>;
	delete(key: string): Promise<void>;
	/** A URL a client can PUT the object to directly, valid for `expiresInSeconds`. */
	signedUploadUrl(key: string, contentType: string, expiresInSeconds?: number): Promise<string>;
	/** A URL a client can GET the object from directly, valid for `expiresInSeconds`. */
	signedDownloadUrl(key: string, expiresInSeconds?: number): Promise<string>;
	/** Rejects while the bucket is unreachable; used by `/ready`. */
	check(): Promise<void>;
	/** Creates the bucket when it does not exist yet. */
	ensureBucket(): Promise<void>;
	close(): void;
};

const defaultExpiry = 15 * 60;

export function createStorage(env: Env): Storage {
	const client = new S3Client({
		endpoint: env.S3_ENDPOINT,
		region: env.S3_REGION,
		forcePathStyle: env.S3_FORCE_PATH_STYLE,
		credentials: {
			accessKeyId: env.S3_ACCESS_KEY_ID,
			secretAccessKey: env.S3_SECRET_ACCESS_KEY,
		},
	});
	const Bucket = env.S3_BUCKET;
	return {
		async put(key, body, contentType) {
			await client.send(
				new PutObjectCommand({
					Bucket,
					Key: key,
					Body: body,
					...(contentType === undefined ? {} : { ContentType: contentType }),
				}),
			);
		},
		async get(key) {
			try {
				const result = await client.send(new GetObjectCommand({ Bucket, Key: key }));
				const body = await result.Body?.transformToByteArray();
				return { body: body ?? new Uint8Array(), contentType: result.ContentType };
			} catch (error) {
				if (error instanceof NoSuchKey) {
					return null;
				}
				throw error;
			}
		},
		async delete(key) {
			await client.send(new DeleteObjectCommand({ Bucket, Key: key }));
		},
		signedUploadUrl(key, contentType, expiresInSeconds = defaultExpiry) {
			return getSignedUrl(
				client,
				new PutObjectCommand({ Bucket, Key: key, ContentType: contentType }),
				{ expiresIn: expiresInSeconds },
			);
		},
		signedDownloadUrl(key, expiresInSeconds = defaultExpiry) {
			return getSignedUrl(client, new GetObjectCommand({ Bucket, Key: key }), {
				expiresIn: expiresInSeconds,
			});
		},
		async check() {
			await client.send(new HeadBucketCommand({ Bucket }));
		},
		async ensureBucket() {
			try {
				await client.send(new HeadBucketCommand({ Bucket }));
			} catch (error) {
				if (!(error instanceof S3ServiceException) || error.$metadata.httpStatusCode !== 404) {
					throw error;
				}
				await client.send(new CreateBucketCommand({ Bucket }));
			}
		},
		close() {
			client.destroy();
		},
	};
}
