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

test("an early app search carries only the current account query into Spotlight", async ({
  member: page,
}) => {
  const release = await holdBack(page, /\/components\/alo\/AloWorkspace\.tsx/);
  const apps = page.getByRole("searchbox", { name: "Apps suchen" });
  const global = page.getByRole("searchbox", { name: "Überall suchen" });
  try {
    await page.goto("/areas");
    await apps.fill("1+1=");
    await expect(
      page.getByRole("region", { name: "Sofortergebnis" }).getByText("= 2", { exact: true }),
    ).toBeVisible();
    await apps.press("Enter");
    await expect(global).toHaveCount(0);
    // A discarded request must not overwrite the valid request waiting for the menu.
    await page.evaluate(() => {
      for (const userId of ["other-account", "00000000-0000-4000-8000-000000000001"]) {
        window.dispatchEvent(
          new CustomEvent("alo-open-spotlight", {
            detail: { userId, epoch: -1, query: "private stale query" },
          }),
        );
      }
    });
  } finally {
    release();
  }
  await expect(global).toHaveValue("1+1=");
  await expect(
    page
      .getByRole("dialog")
      .getByRole("region", { name: "Sofortergebnis" })
      .getByText("= 2", { exact: true }),
  ).toBeVisible();
  await global.press("Escape");
  await expect(apps).toBeFocused();
});

const settingsFile = /\/components\/mira\/MiraAiSettingsScreen\.tsx/;
const openSettings = (page: Page) =>
  page.getByRole("button", { name: /KI-Zugang einrichten/ }).click();
// Without any access its window is open at once and covers the heading of the settings.
const settings = (page: Page) => page.getByRole("dialog", { name: "KI-Anbieter" });
const tryAgain = (page: Page) =>
  page
    .getByRole("alert")
    .filter({ hasText: "konnte nicht geladen werden" })
    .getByRole("button", { name: "Erneut versuchen" });
const reload = (page: Page) => page.getByRole("button", { name: "Seite neu laden" });

test("a part that could not be loaded can be tried again", async ({ member: page }) => {
  await page.route(settingsFile, (route) => route.abort());
  await page.goto("/ai");
  await openSettings(page);
  await expect(tryAgain(page)).toBeVisible();
  await page.unroute(settingsFile);
  await tryAgain(page).click();
  // Depending on the browser the second try fetches the file or repeats the first failure.
  await expect(settings(page).or(reload(page))).toBeVisible();
  await expect(tryAgain(page)).toHaveCount(0);
});

test("a part that keeps failing offers to load the page again", async ({ member: page }) => {
  await page.route(settingsFile, (route) => route.abort());
  await page.goto("/ai");
  await openSettings(page);
  await tryAgain(page).click();
  await expect(reload(page)).toBeFocused();
  await page.unroute(settingsFile);
  await reload(page).click();
  await openSettings(page);
  await expect(settings(page)).toBeVisible();
});

test("an unknown game leads to the games page", async ({ member: page }) => {
  await page.goto("/games?game=unbekannt");
  await expect(page.getByRole("heading", { level: 1, name: "Spiele" })).toBeVisible();
  await expect(dock(page)).toBeVisible();
});

function hydrationErrors(page: Page) {
  const errors: string[] = [];
  const keep = (message: string) => {
    if (/hydrat|Minified React error #(?:418|423)/i.test(message)) errors.push(message);
  };
  page.on("pageerror", (error) => keep(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") keep(message.text());
  });
  return errors;
}

test("a desktop visitor opens the root without a hydration mismatch and can sign in", async ({
  guest: page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors = hydrationErrors(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Willkommen zurück" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Mit Google fortfahren" })).toBeVisible();
  await expect(page.getByText("oder mit E-Mail")).toBeVisible();
  await expect(page.getByRole("button", { name: "Anmelden", exact: true })).toBeVisible();
  await expect(page.locator(".alo-start-dock")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a cold desktop game URL initially hides the stable dock and hydrates without errors", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors = hydrationErrors(page);
  const release = await holdBack(page, /\/(?:src|node_modules|@[\w-]+)\/(?!.*\.css)/);
  try {
    // A real game ID is necessary: the route intentionally treats unknown IDs as catalogue URLs.
    await page.goto("/games?game=grid-defense", { waitUntil: "commit" });
    await expect(page.locator(".alo-start-dock")).toHaveCount(1);
    await expect(page.locator("html")).toHaveAttribute("data-alo-start-dock", "hidden");
    await expect(page.locator(".alo-start-dock")).not.toBeVisible();
  } finally {
    release();
  }
  await expect(page.locator(".alo-start-dock")).toHaveCount(0);
  const overview = page.getByRole("link", { name: "Zur Spieleübersicht" });
  await expect(overview).toBeVisible();
  await overview.click();
  await expect(page.getByRole("heading", { level: 1, name: "Spiele" })).toBeVisible();
  await expect(dock(page)).toBeVisible();
  expect(errors).toEqual([]);
});
