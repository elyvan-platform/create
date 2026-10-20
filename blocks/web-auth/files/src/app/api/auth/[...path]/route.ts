import { proxyAuth } from "../../../../auth/proxy.ts";
import { loadEnv } from "../../../../env/load.ts";

export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
	return proxyAuth(request, loadEnv().API_URL);
}

export function POST(request: Request): Promise<Response> {
	return proxyAuth(request, loadEnv().API_URL);
}
