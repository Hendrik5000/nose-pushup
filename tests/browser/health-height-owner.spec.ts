import { open } from "./checks";
import { expect, test } from "./fixtures";
import { fillAccount } from "./filled-account";

test("Health never loads somebody else's height and only changes the current local account", async ({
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
    localStorage.setItem("alo-health-height-cm", "180");
    for (const scope of ["unconfigured", "supabase%3Ahttps%3A%2F%2Falo-browser-test.invalid"]) {
      localStorage.setItem(
        `alo-health-height-cm:v2:${scope}:00000000-0000-4000-8000-000000000002`,
        "195",
      );
    }
  });
  await open(page, "/health");
  await page.getByRole("tab", { name: "Fitness", exact: true }).click();
  const region = page.getByRole("region", { name: "BMI (lokal)" });
  const height = region.getByRole("spinbutton", { name: "Körpergröße in Zentimetern" });
  await expect(height).toHaveValue("");
  await height.fill("165");
  await region.getByRole("button", { name: "Speichern" }).click();
  await expect(region).toContainText("Körpergröße für dein Konto lokal gespeichert");
  await page.reload();
  await page.getByRole("tab", { name: "Fitness", exact: true }).click();
  await expect(height).toHaveValue("165");
  const saved = await page.evaluate(() => ({
    legacy: localStorage.getItem("alo-health-height-cm"),
    own: Object.keys(localStorage)
      .filter(
        (key) =>
          key.startsWith("alo-health-height-cm:v2:") &&
          key.endsWith("00000000-0000-4000-8000-000000000001"),
      )
      .map((key) => localStorage.getItem(key)),
    other: Object.keys(localStorage)
      .filter(
        (key) =>
          key.startsWith("alo-health-height-cm:v2:") &&
          key.endsWith("00000000-0000-4000-8000-000000000002"),
      )
      .map((key) => localStorage.getItem(key)),
  }));
  expect(saved.legacy).toBe("180");
  expect(saved.own).toContain("165");
  expect(saved.other).toEqual(["195", "195"]);
});
