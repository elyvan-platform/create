import packageJson from "../../../package.json";

export function GET(): Response {
	return Response.json({ name: packageJson.name, version: packageJson.version });
}
