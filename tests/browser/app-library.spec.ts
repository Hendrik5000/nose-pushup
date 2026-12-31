import { type Page } from "@playwright/test";
import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

/** The server says yes to the role check, as it does for a real admin. */
async function beAdmin(page: Page) {
  await page.route("**/_serverFn/**", (route) => {
    const id = new URL(route.request().url()).pathname.split("/").pop()!;
    return Buffer.from(id, "base64").toString().includes("getAdminAreaAccessStatus")
      ? route.fulfill({ json: { result: "granted" } })
      : route.fallback();
  });
}
const group = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

test("the library shows its apps in groups, each only to be opened", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await open(page, "/areas");
    await expect(group(page, "Training & Gesundheit").getByRole("link")).toHaveCount(7);
    await expect(group(page, "Wettkampf & Sport").getByRole("link")).toHaveCount(6);
    const list = page.getByRole("navigation", { name: "Alle Alo-Apps" });
    await expect(list.getByRole("button")).toHaveCount(0);
    await expect(group(page, "Nur für Admins")).toHaveCount(0);
    expect(
      await page
        .locator(".alo-shell-library-scroll")
        .evaluate((one) => one.scrollWidth - one.clientWidth),
    ).toBe(0);
  }
});

test("arranging the dock gives every app a sign to add it", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  await open(page, "/areas");
  await page.getByRole("button", { name: "Dock bearbeiten" }).click();
  const tile = group(page, "Training & Gesundheit");
  await expect(page.getByRole("region", { name: "Dock-Kontoabgleich" })).toContainText(
    "auf diesem Gerät gespeichert",
  );
  await expect(tile.getByRole("button")).toHaveCount(7);
  await tile.getByRole("button", { name: /Gesundheit/ }).press("Enter");
  await page.getByRole("button", { name: "Neonhain ersetzen" }).click();
  await expect(
    page.locator(".alo-shell-dock").getByRole("link", { name: "Gesundheit" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Fertig" }).click();
  await expect(tile.getByRole("button")).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 844 });
  await open(page, "/areas");
  await expect(
    page.locator(".alo-shell-dock").getByRole("link", { name: "Gesundheit" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Dock bearbeiten" }).click();
  await expect(page.getByRole("region", { name: "Dock-Kontoabgleich" })).toBeVisible();
  expect(
    await page.locator(".alo-shell-edit").evaluate((one) => one.scrollWidth - one.clientWidth),
  ).toBe(0);
});

test("admins find their pages in one group at the end", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  await beAdmin(page);
  await open(page, "/areas");
  const admin = group(page, "Nur für Admins");
  await expect(admin.getByRole("link")).toHaveText(["Verwaltung", "Leitstelle", "Dart-Duell"]);
  await expect(
    page.getByRole("navigation", { name: "Alle Alo-Apps" }).getByRole("heading").last(),
  ).toHaveText("Nur für Admins");
  await page.getByRole("searchbox", { name: "Apps suchen" }).fill("Leitstelle");
  await expect(admin.getByRole("link")).toHaveText(["Leitstelle"]);
});
