import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const dock = (page: Page) => page.getByRole("navigation", { name: "Alo-Dock" });
const openPlayground = async (page: Page) => {
  await page.goto("/ai");
  await page.getByRole("button", { name: "Playground", exact: true }).click();
  const playground = page.getByRole("dialog", { name: "Playground" });
  await expect(playground).toBeVisible();
  return playground;
};

test("the dock changes pages without loading the app again", async ({ member: page }) => {
  await page.goto("/ai");
  await expect(dock(page)).toBeVisible();
  await page.evaluate(() => Object.assign(window, { stillTheSameApp: true }));
  for (const [name, path] of [
    ["Nexus", "/chat"],
    ["Einstellungen", "/profile"],
    ["App-Bibliothek", "/areas"],
    ["Mira", "/ai"],
  ]) {
    await dock(page).getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(dock(page).locator('[aria-current="page"]')).toHaveAccessibleName(name);
  }
  expect(await page.evaluate(() => "stillTheSameApp" in window)).toBe(true);
});

test("a template becomes a playable game in the playground without any AI access", async ({
  member: page,
}) => {
  const playground = await openPlayground(page);
  await playground.getByRole("button", { name: /Wissensduell/ }).click();
  await expect(playground.getByText("Frage 1 von 5")).toBeVisible();
  await playground.getByRole("button", { name: "56", exact: true }).click();
  await expect(playground.getByText("1 Punkt", { exact: true })).toBeVisible();

  // Installing always asks first.
  await playground.getByRole("button", { name: /^Installieren/ }).click();
  await expect(playground.getByText("„Wissensduell“ installieren?")).toBeVisible();
  await playground.getByRole("button", { name: "Abbrechen", exact: true }).click();
  await expect(playground.getByText("„Wissensduell“ installieren?")).toBeHidden();

  await playground.getByRole("button", { name: "Playground schließen" }).click();
  await expect(playground).toBeHidden();
  await expect(page).toHaveURL(/\/ai$/);
  await expect(page.getByText("Persönliche Vorschau")).toBeVisible();
});

test("the playground asks for AI access before it takes an own idea", async ({ member: page }) => {
  const playground = await openPlayground(page);
  await playground.getByRole("textbox").fill("Eine Packliste für den Urlaub");
  await expect(playground.getByRole("button", { name: "KI-Zugang einrichten" })).toBeVisible();
  await expect(playground.getByRole("button", { name: "Mit Mira bauen" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(playground).toBeHidden();
});
