import { open } from "./checks";
import { expect, test } from "./fixtures";
import { fillAccount } from "./filled-account";

test("theme favorites adopt the old device list only on explicit action and keep another account untouched", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  tables.postfach_items = tables.postfach_items.filter((item) => item.kind !== "battle_invitation");
  // Keep this settings/sync scenario isolated from the filled-account battle invitation modal.
  await page.route("**/rest/v1/rpc/get_my_pending_battle_invitations", async (route) => {
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "*",
    };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    await route.fulfill({ json: [], headers });
  });
  await page.addInitScript(() => {
    if (localStorage.getItem("theme-favorite-fixture")) return;
    localStorage.setItem("theme-favorite-fixture", "1");
    localStorage.setItem("alo-theme-favorites", '["rose"]');
    for (const scope of ["unconfigured", "supabase%3Ahttps%3A%2F%2Falo-browser-test.invalid"]) {
      localStorage.setItem(
        `alo-theme-favorites:v2:${scope}:00000000-0000-4000-8000-000000000002`,
        '["mono"]',
      );
    }
  });
  await open(page, "/settings/appearance");
  await page.getByText("Farbwelt", { exact: true }).click();
  const rose = page.getByRole("button", { name: "Favorit: Rosé", exact: true });
  await expect(rose).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Bisherige Gerätefavoriten übernehmen" }).click();
  await expect(rose).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "Favorit: Monochrom", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Nur Favoriten (1)", exact: true }).click();
  await expect(rose).toBeVisible();
  await expect(page.getByRole("button", { name: "Favorit: Monochrom", exact: true })).toHaveCount(
    0,
  );
  await rose.click();
  await expect(page.getByRole("button", { name: "Favorit: Monochrom", exact: true })).toBeVisible();
  await expect(rose).toHaveAttribute("aria-pressed", "false");
  const storageResult = await page.evaluate(() => ({
    legacy: localStorage.getItem("alo-theme-favorites"),
    other: Object.keys(localStorage)
      .filter(
        (key) =>
          key.startsWith("alo-theme-favorites:v2:") &&
          key.endsWith("00000000-0000-4000-8000-000000000002"),
      )
      .map((key) => localStorage.getItem(key)),
    own: Object.keys(localStorage)
      .filter(
        (key) =>
          key.startsWith("alo-theme-favorites:v2:") &&
          key.endsWith("00000000-0000-4000-8000-000000000001"),
      )
      .map((key) => localStorage.getItem(key)),
  }));
  expect(storageResult.legacy).toBe('["rose"]');
  expect(storageResult.other).toEqual(['["mono"]', '["mono"]']);
  expect(storageResult.own).toContain("[]");
});
