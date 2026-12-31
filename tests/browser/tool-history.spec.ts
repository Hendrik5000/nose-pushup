import { expect, test } from "./fixtures";
import { fillAccount } from "./filled-account";

test("tools opened from a different app or the hub update the private recent list", async ({
  member: page,
}) => {
  (await fillAccount(page)).postfach_items = [];
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto("/health");
  await page.locator('.tool-shelf [data-tool="body"]:visible').first().click();
  await expect(page.getByRole("dialog", { name: "Körpermaße" })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.goto("/tools");
  const list = page.getByRole("navigation", { name: "Alo-Werkzeuge" });
  const recent = list.getByRole("region", { name: "Zuletzt benutzt" });
  await expect(recent.getByRole("button").first()).toHaveAccessibleName(
    "Körpermaße wieder öffnen",
  );
  await list.getByRole("button", { name: "Maximalkraft öffnen", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Maximalkraft" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(recent.getByRole("button").first()).toHaveAccessibleName(
    "Maximalkraft wieder öffnen",
  );

  const scope = await page.evaluate(async () => {
    const from = (path: string) => import(/* @vite-ignore */ path);
    const store = await from("/src/lib/alo-store.ts");
    const history = await from("/src/lib/recent-tool-history.ts");
    const owner = store.getAloOwner();
    const epoch = store.getAloOwnerEpoch();
    const other = "synthetic-other-owner";
    const otherKey = history.recentToolHistoryKey(other);
    localStorage.setItem(otherKey, '["qr"]');
    history.rememberRecentTool(other, epoch, "pdf");
    history.rememberRecentTool(owner, epoch + 1, "pdf");
    history.rememberRecentTool(owner, epoch, "darts");
    return {
      other: localStorage.getItem(otherKey),
      foreignRead: history.readRecentToolHistory(other, epoch),
      own: history.readRecentToolHistory(owner, epoch),
    };
  });
  expect(scope.other).toBe('["qr"]');
  expect(scope.foreignRead).toEqual([]);
  expect(scope.own).toEqual(["max", "body"]);
});
