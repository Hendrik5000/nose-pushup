import { open, problems } from "./checks";
import { expect, test } from "./fixtures";

test("a failed question is reported once and can be sent again", async ({ member: page }) => {
  let sent = 0;
  await page.route("**/_serverFn/**", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    sent++;
    await route.fulfill({ status: 500, contentType: "text/plain", body: "" });
  });
  await open(page, "/coach");
  await page.getByRole("button", { name: "Wie war meine Woche?" }).click();
  const alert = page.locator("main").getByRole("alert");
  await expect(alert).toBeVisible();
  await expect(page.getByText("Wie war meine Woche?")).toHaveCount(1);
  await expect(page.locator('[data-speaker="assistant"]')).toHaveCount(0);
  const before = sent;
  await alert.getByRole("button", { name: "Erneut senden" }).click();
  await expect.poll(() => sent).toBeGreaterThan(before);
  await expect(page.locator('[data-speaker="user"]')).toHaveCount(1);
  await expect(alert).toBeVisible();
  expect(await problems(page)).toEqual([]);
});
