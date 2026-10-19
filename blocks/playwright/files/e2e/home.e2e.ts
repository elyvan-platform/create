import { expect, test } from "@playwright/test";

test("the home page renders its heading", async ({ page }) => {
	await page.goto("/");
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("the health endpoint answers", async ({ request }) => {
	const response = await request.get("/health");
	expect(response.ok()).toBe(true);
	expect(await response.json()).toEqual({ status: "ok" });
});
