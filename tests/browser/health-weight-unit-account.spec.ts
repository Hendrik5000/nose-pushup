import { open } from "./checks";
import { expect, test } from "./fixtures";
import { fillAccount } from "./filled-account";

test("Health weight units are an explicit personal setting, not a shared device value", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  tables.postfach_items = tables.postfach_items.filter((item) => item.kind !== "battle_invitation");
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
    localStorage.setItem("alo-health-weight-unit", "lb");
    for (const scope of ["unconfigured", "supabase%3Ahttps%3A%2F%2Falo-browser-test.invalid"]) {
      localStorage.setItem(
        `alo-health-weight-unit:v2:${scope}:00000000-0000-4000-8000-000000000002`,
        "lb",
      );
    }
  });
  await open(page, "/health#health-fitness");
  const group = page.getByRole("group", { name: "Gewichtseinheit" });
  const pounds = group.getByRole("button", { name: "Pfund (lb)" });
  await expect(pounds).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Bisherige Geräteeinheit übernehmen" }).click();
  await expect(pounds).toHaveAttribute("aria-pressed", "true");
  await group.getByRole("button", { name: "Kilogramm" }).click();
  await expect(pounds).toHaveAttribute("aria-pressed", "false");
  const saved = await page.evaluate(() => ({
    legacy: localStorage.getItem("alo-health-weight-unit"),
    own: Object.keys(localStorage)
      .filter(
        (key) =>
          key.startsWith("alo-health-weight-unit:v2:") &&
          key.endsWith("00000000-0000-4000-8000-000000000001"),
      )
      .map((key) => localStorage.getItem(key)),
    other: Object.keys(localStorage)
      .filter(
        (key) =>
          key.startsWith("alo-health-weight-unit:v2:") &&
          key.endsWith("00000000-0000-4000-8000-000000000002"),
      )
      .map((key) => localStorage.getItem(key)),
  }));
  expect(saved.legacy).toBe("lb");
  expect(saved.own).toContain("kg");
  expect(saved.other).toEqual(["lb", "lb"]);
});
