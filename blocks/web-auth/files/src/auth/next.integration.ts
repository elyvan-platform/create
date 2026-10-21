import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nextPath, withNext } from "./next.ts";

describe("next path", () => {
	it("keeps paths on this site", () => {
		assert.equal(nextPath("/invitations/abc"), "/invitations/abc");
		assert.equal(nextPath("/account?tab=security"), "/account?tab=security");
	});

	it("never sends users to another site", () => {
		for (const value of [
			"//evil.example",
			"/\\evil.example",
			"https://evil.example",
			"evil",
			"",
			"/\t/evil.example",
			"/\n/evil.example",
			"/%09/evil.example".replace("%09", "\t"),
			"/\r\n//evil.example",
		]) {
			assert.equal(nextPath(value), "/account");
		}
		assert.equal(nextPath(undefined), "/account");
		assert.equal(nextPath(["/a", "/b"]), "/account");
	});

	it("carries next over, except the default", () => {
		assert.equal(withNext("/sign-up", "/account"), "/sign-up");
		assert.equal(withNext("/sign-up", "/invitations/a b"), "/sign-up?next=%2Finvitations%2Fa%20b");
		assert.equal(withNext("/sign-in?x=1", "/i"), "/sign-in?x=1&next=%2Fi");
	});
});
