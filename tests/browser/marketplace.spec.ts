import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const search = (page: Page) => page.getByRole("searchbox", { name: "Apps und Spiele suchen" });
const collection = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Marketplace-Kategorien" })
    .getByRole("button", { name, exact: true });

test("an app is installed after its permissions were shown, switched on and opened from the list", async ({
  member: page,
}) => {
  await page.goto("/marketplace");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Marketplace");
  const games = page.getByRole("region", { name: "Spiele" });
  await expect(games.getByText("Energiepfad-Puzzle")).toBeVisible();

  await games.getByRole("button", { name: "Details zu Kupferkern ansehen" }).click();
  const details = page.getByRole("dialog");
  await expect(details.getByRole("heading", { name: "Was diese App verwendet" })).toBeVisible();
  await details.getByRole("button", { name: "Installieren" }).click();
  await expect(details.getByRole("status")).toContainText("Aktiviere die App");
  await details.getByRole("button", { name: "Aktivieren", exact: true }).click();
  await expect(details.getByRole("button", { name: "App öffnen" })).toBeVisible();

  // The app has moved to the installed ones, and so does the keyboard focus.
  await page.keyboard.press("Escape");
  const manage = page.getByRole("button", { name: "Installierte verwalten" });
  await expect(manage).toBeFocused();
  await expect(page.getByRole("button", { name: "Kupferkern. Details öffnen" })).toHaveCount(0);
  await manage.press("Enter");
  await page.getByRole("button", { name: "Öffnen: Kupferkern" }).click();
  await expect(page).toHaveURL(/\/games\?game=kupferkern/);
});

test("closing the details returns the keyboard focus to the app", async ({ member: page }) => {
  await page.goto("/marketplace");
  const app = page.getByRole("button", { name: "Details zu Grid Defense ansehen" });
  await app.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(app).toBeFocused();
});

test("search also finds what Alo already contains, and a collection ends the search", async ({
  member: page,
}) => {
  await page.goto("/marketplace");
  await search(page).fill("nexus");
  await expect(page.getByRole("heading", { name: "1 Treffer" })).toBeVisible();
  await expect(page.getByText("Schon in Alo")).toBeVisible();
  await collection(page, "Offiziell").click();
  await expect(search(page)).toHaveValue("");
  await expect(page.getByRole("region", { name: "Werkzeuge" })).toBeVisible();

  await search(page).fill("nexus");
  await page.getByRole("link", { name: "Öffnen: Nexus Chat" }).click();
  await expect(page).toHaveURL(/\/chat$/);
});

test("recommended apps are listed and own apps start in the playground", async ({
  member: page,
}) => {
  await page.goto("/marketplace");
  await collection(page, "Empfohlen").click();
  const recommended = page.getByRole("region", { name: "Empfohlene Apps" });
  await expect(recommended.getByRole("link")).toHaveCount(5);
  await page.getByRole("link", { name: "App bauen" }).click();
  await expect(page).toHaveURL(/\/ai#playground$/);
  await expect(page.locator(".mi-playground")).toBeVisible();
});

test("the side navigation on a wide screen ends a search as well", async ({ member: page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/marketplace");
  await search(page).fill("gibtesnicht");
  await expect(page.getByRole("heading", { name: "Keine Treffer" })).toBeVisible();
  await collection(page, "Offiziell").click();
  await expect(page.getByRole("region", { name: "Spiele" })).toBeVisible();
});

test("guests see the catalogue without buttons that need an account", async ({ guest: page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/marketplace");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Marketplace");
  await expect(page.getByRole("region", { name: "Spiele" })).toBeVisible();
  await page.getByRole("button", { name: "Details zu Kupferkern ansehen" }).click();
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "Installieren" }),
  ).toBeDisabled();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});
