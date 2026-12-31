import { open } from "./checks";
import { expect, test } from "./fixtures";
import { fillAccount } from "./filled-account";

test("Life RPG keeps the last confirmed training count when the network read fails", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  let unavailable = false;
  let count = 12;
  let reads = 0;
  await page.route("**/rest/v1/workouts?*", async (route) => {
    if (route.request().method() !== "HEAD") return route.fallback();
    reads += 1;
    return route.fulfill({
      status: unavailable ? 503 : 200,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-expose-headers": "content-range",
        "content-range": `0-0/${count}`,
      },
    });
  });
  await open(page, "/profile");
  await page.getByRole("button", { name: "Charakter", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Dein Charakter" });
  await dialog.locator("summary", { hasText: "Stärke" }).click();
  await expect(dialog.getByText("12 Trainings", { exact: true })).toBeVisible();

  const before = reads;
  unavailable = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => reads).toBeGreaterThan(before);
  await expect(dialog.getByText("12 Trainings", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Letzter Stand", { exact: false }).first()).toBeVisible();
  await expect(dialog.getByText("0 Trainings", { exact: true })).toHaveCount(0);

  unavailable = false;
  count = 4;
  await dialog.getByRole("button", { name: "Erneut abgleichen" }).click();
  await expect(dialog.getByText("4 Trainings", { exact: true })).toBeVisible();
  await expect(dialog.getByText("12 Trainings", { exact: true })).toHaveCount(0);
});
