import type { Page } from "@playwright/test";
import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const library = (page: Page) => page.getByRole("link", { name: "App-Bibliothek", exact: true });
const dock = (page: Page) => page.getByRole("navigation", { name: "Alo-Dock" });

for (const [width, height] of [
  [320, 640],
  [390, 844],
  [1280, 800],
])
  test(`quick actions fit and lie above the dock at ${width} px`, async ({ member: page }) => {
    await page.setViewportSize({ width, height });
    await open(page, "/areas");
    await library(page).press("Shift+F10");
    const sheet = page.getByRole("dialog", { name: "Schnellaktionen" });
    await expect(sheet).toBeVisible();
    const box = (await sheet.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y).toBeGreaterThanOrEqual(0);
    if (width < 640) expect(Math.round(box.y + box.height)).toBe(height);
    else expect(box.y + box.height).toBeLessThan(height);
    for (const button of await sheet.getByRole("button").all())
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    // Nothing of the dock may be pressed through the sheet.
    const covered = await page.locator(".alo-shell-dock").evaluate((one) => {
      const { left, top, width, height } = one.getBoundingClientRect();
      return one.contains(document.elementFromPoint(left + width / 2, top + height / 2));
    });
    expect(covered).toBe(false);
  });

test("quick actions lead to search, the dock editor and the last apps", async ({
  member: page,
}) => {
  await open(page, "/health");
  await open(page, "/alarm");
  await library(page).press("Shift+F10");
  const sheet = page.getByRole("dialog", { name: "Schnellaktionen" });
  await expect(sheet.getByRole("region", { name: "Zuletzt geöffnet" })).toContainText("Gesundheit");
  await sheet.getByRole("button", { name: "Dock anpassen" }).click();
  await expect(page).toHaveURL(/\/areas$/);
  await expect(page.getByRole("region", { name: "Dock bearbeiten" })).toBeVisible();

  await library(page).press("Shift+F10");
  await sheet.getByRole("button", { name: "Überall suchen" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("dialog").getByRole("searchbox").first()).toBeVisible();
});

test("the dock shows only icons, says their names and stays usable while it is edited", async ({
  member: page,
}) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 780 });
    await open(page, "/areas");
    await expect(dock(page)).toHaveText("");
    for (const name of ["Mira", "Nexus", "Neonhain", "App-Bibliothek", "Einstellungen"])
      await expect(dock(page).getByRole("link", { name, exact: true })).toBeVisible();
    expect(await dock(page).evaluate((one) => one.scrollWidth - one.clientWidth)).toBe(0);
  }
  await page.getByRole("button", { name: "Dock bearbeiten" }).click();
  const editor = page.getByRole("region", { name: "Dock bearbeiten" });
  await expect(editor.getByRole("listitem")).toHaveCount(4);
  await editor.getByRole("button", { name: "Nexus nach links" }).click();
  await expect(editor.getByRole("listitem").first()).toContainText("Nexus");
  // The handle lies over the icon without hiding it.
  const handle = dock(page).getByRole("button", { name: "Nexus im Dock ziehen" });
  await expect(handle).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await editor.getByRole("button", { name: "Fertig" }).click();
  await expect(editor).toHaveCount(0);
});

test("a menu opened in the middle of a phone stays on the screen", async ({ member: page }) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  await open(page, "/chat");
  await page.getByRole("button", { name: /Frühsport/ }).click({ button: "right" });
  const sides = () =>
    page.getByRole("menu").evaluate((one) => {
      const { left, right } = one.getBoundingClientRect();
      return left >= 8 && right <= innerWidth - 8;
    });
  await expect.poll(sides).toBe(true);
});
