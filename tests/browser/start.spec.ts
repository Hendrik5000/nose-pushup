import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const dock = (page: Page) => page.getByRole("navigation", { name: "Alo-Dock" });

/** Holds back a source file until `release` is called, like a slow connection. */
async function holdBack(page: Page, file: RegExp) {
  let release = () => {};
  const open = new Promise<void>((resolve) => (release = resolve));
  await page.route(file, async (route) => {
    await open;
    await route.fallback();
  });
  return release;
}

test("the first picture has the saved look and the dock's place", async ({ member: page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("np-theme", "forest");
    localStorage.setItem("alo-theme-mode", "light");
  });
  // Every module, but no stylesheet: those belong to the first picture.
  const release = await holdBack(page, /\/(?:src|node_modules|@[\w-]+)\/(?!.*\.css)/);
  await page.goto("/ai", { waitUntil: "commit" });
  await expect(page.getByRole("status", { name: "Alo wird geladen" })).toBeAttached();
  await expect(page.locator(".alo-start-dock")).toHaveCount(1);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forest");
  await expect(page.locator("html")).toHaveAttribute("data-theme-mode", "light");
  release();
  await expect(dock(page)).toBeVisible();
  await expect(page.locator(".alo-start-dock")).toHaveCount(0);
});

test("Ctrl+K before the plus menu is loaded opens its search", async ({ member: page }) => {
  const release = await holdBack(page, /\/components\/alo\/AloWorkspace\.tsx/);
  await page.goto("/training");
  await expect(dock(page)).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  release();
  await expect(page.getByRole("searchbox", { name: "Überall suchen" })).toBeVisible();
});

test("a part that could not be loaded says so and can be tried again", async ({ member: page }) => {
  const file = /\/components\/mira\/MiraAiSettingsScreen\.tsx/;
  await page.route(file, (route) => route.abort());
  await page.goto("/ai");
  await page.getByRole("button", { name: /KI-Zugang einrichten/ }).click();
  const notice = page.getByRole("alert").filter({ hasText: "konnte nicht geladen werden" });
  await expect(notice).toBeVisible();
  await page.unroute(file);
  await notice.getByRole("button", { name: "Erneut versuchen" }).click();
  await expect(page.getByRole("heading", { name: "KI-Einstellungen" })).toBeVisible();
  await expect(notice).toHaveCount(0);
});

test("an unknown game leads to the games page", async ({ member: page }) => {
  await page.goto("/games?game=unbekannt");
  await expect(page.getByRole("heading", { level: 1, name: "Spiele" })).toBeVisible();
  await expect(dock(page)).toBeVisible();
});
