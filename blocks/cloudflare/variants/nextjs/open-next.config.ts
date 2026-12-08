import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Pages prerendered at build time are read from static assets (a read-only cache, no R2 or KV).
export default defineCloudflareConfig({ incrementalCache: staticAssetsIncrementalCache });
