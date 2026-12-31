import type { Page } from "@playwright/test";
import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const colour = (page: Page) =>
  page.evaluate(() => document.documentElement.style.getPropertyValue("--primary"));
const dock = (page: Page) =>
  page.locator(".alo-dock-glider").evaluate((place) => getComputedStyle(place).backgroundImage);
const row = (page: Page, name: string) =>
  page.locator("button.settings-fold").filter({ hasText: name });

test("a colour world shows at once, also over an own accent, and is still there later", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  await open(page, "/settings/appearance");
  await row(page, "Farbwelt").click();
  await page.getByLabel("Eigene Akzentfarbe wählen").fill("#12abcf");
  await expect.poll(() => colour(page)).toBe("#12abcf");

  const before = await dock(page);
  await page.getByRole("button", { name: /^Feuerrot –/ }).click();
  await expect(page.getByText("Design im Profil gespeichert.")).toBeVisible();
  await expect(row(page, "Farbwelt")).toContainText("Feuerrot");
  const red = await colour(page);
  expect(red).not.toBe("#12abcf");
  expect(await dock(page)).not.toBe(before);

  await page.keyboard.press("Escape");
  // Away and back: what the page still remembers of the account is older than the choice.
  await page.getByRole("link", { name: "Zurück zu Einstellungen" }).click();
  await page.getByRole("link", { name: /^Darstellung/ }).click();
  await row(page, "Farbwelt").click();
  await expect(page.getByRole("button", { name: /^Feuerrot –/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(await colour(page)).toBe(red);
  await page.reload();
  await expect(row(page, "Farbwelt")).toContainText("Feuerrot");
  expect(await colour(page)).toBe(red);
});

test("a colour the account could not store stays on the device and is stored later", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  await open(page, "/settings/appearance");
  let refused = 0;
  const refuse = (route: import("@playwright/test").Route) =>
    route.request().method() === "PATCH"
      ? (refused++, route.fulfill({ status: 500, json: { message: "no" } }))
      : route.fallback();
  await page.route("**/rest/v1/profiles*", refuse);
  await row(page, "Farbwelt").click();
  await page.getByRole("button", { name: /^Grün –/ }).click();
  await expect(page.getByText(/^Design übernommen\. Im Profil/)).toBeVisible();
  const green = await colour(page);
  expect(refused).toBeGreaterThan(0);

  await page.unroute("**/rest/v1/profiles*", refuse);
  await page.reload();
  await expect(row(page, "Farbwelt")).toContainText("Grün");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("alo-theme-choice"))).toBeNull();
  expect(await colour(page)).toBe(green);
});

test("a menu colour colours the dock, neutral gives it back to the palette", async ({
  member: page,
}) => {
  await fillAccount(page).then((tables) => {
    tables.postfach_items = [];
  });
  await open(page, "/settings/appearance");
  await row(page, "Menüfarbe").click();
  const palette = await dock(page);
  const seen = new Set([palette]);
  for (const name of ["Blau", "Violett", "Grün", "Amber"]) {
    await page.getByRole("button", { name: `${name} auswählen` }).click();
    await expect(row(page, "Menüfarbe")).toContainText(name);
    seen.add(await dock(page));
  }
  expect(seen.size).toBe(5);
  await page.getByRole("button", { name: "Neutral auswählen" }).click();
  await expect.poll(() => dock(page)).toBe(palette);
});
