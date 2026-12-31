import { open } from "./checks";
import { expect, test } from "./fixtures";
import { fillAccount } from "./filled-account";

test("Life RPG refreshes an actual Workspace task while the character dialog stays open", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  await page.route("**/rest/v1/rpc/get_my_pending_battle_invitations", async (route) => {
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "*",
    };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    await route.fulfill({ json: [], headers });
  });
  await open(page, "/profile");
  await page.getByRole("button", { name: "Charakter", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Dein Charakter" });
  await dialog.locator("summary", { hasText: "Disziplin" }).click();
  await expect(dialog.getByText("0 erledigte Aufgaben", { exact: true })).toBeVisible();
  await page.evaluate(() => {
    const owner = "00000000-0000-4000-8000-000000000001";
    for (const scope of ["unconfigured", "supabase%3Ahttps%3A%2F%2Falo-browser-test.invalid"]) {
      const key = `alo-workspace:v2:${scope}:${owner}`;
      const rows = JSON.parse(localStorage.getItem(key) ?? "[]");
      rows.push({
        id: "life-refresh-task",
        kind: "task",
        body: { title: "Testaufgabe", done: true, source: "Mira" },
        updatedAt: "2026-01-01T10:00:00.000Z",
        revision: 1,
        dirty: false,
        deleted: false,
      });
      localStorage.setItem(key, JSON.stringify(rows));
    }
    window.dispatchEvent(new Event("alo-data-changed"));
  });
  await expect(dialog.getByText("1 erledigte Aufgaben", { exact: true })).toBeVisible();
  await expect(dialog.getByText("0 erledigte Aufgaben", { exact: true })).toHaveCount(0);
  await expect(dialog).toBeVisible();
});
