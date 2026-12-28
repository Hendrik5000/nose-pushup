import type { Page } from "@playwright/test";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

/** A full account without the open battle invitation, whose window lies over every page. */
async function fill(page: Page) {
  const tables = await fillAccount(page);
  tables.postfach_items = tables.postfach_items.filter(({ kind }) => kind !== "battle_invitation");
}

test("Health shows the day as rings and the week as nights", async ({ member: page }) => {
  await fill(page);
  await page.goto("/health");
  const rings = page.getByRole("list", { name: "Heute im Vergleich zum Tagesziel" });
  await expect(rings.getByRole("listitem")).toHaveCount(2);
  await expect(rings).toContainText(/Schritte\d+ %von 8\.000/);

  // The number counts up, but ends at exactly what was recorded.
  const steps = page.locator(".health-classic-today-measurements dd").first();
  await expect(steps).toHaveText(/^\d\.\d{3}$/);
  const recorded = await steps.textContent();
  await expect(page.locator("#health-panel-aktivitaet")).toContainText(`${recorded} / 8.000`);

  await page.goto("/health#health-sleep");
  const nights = page.getByRole("figure", { name: "Schlafdauer der letzten sieben Tage" });
  await expect(nights.getByRole("listitem")).toHaveCount(7);
  await expect(nights).toContainText("7 von 7 Tagen");
});

test("a drink fills the glass", async ({ member: page }) => {
  await page.goto("/health#health-fitness");
  const water = page.locator("section", { hasText: "bis zum Tagesziel" }).last();
  const level = () =>
    water
      .locator(".health-glass")
      .evaluate((glass) => Number(getComputedStyle(glass).getPropertyValue("--level")));
  await expect.poll(level).toBe(0);
  await water.getByRole("button", { name: "+500 ml" }).click();
  await expect.poll(level).toBeCloseTo(0.2);
  await expect(water).toContainText("0,50 / 2,5 L");
});

test("with less motion, Health stands still from the start", async ({ member: page }) => {
  await fill(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/health");
  await expect(page.locator(".health-rings")).toBeVisible();
  const moving = await page.evaluate(
    () =>
      document
        .getAnimations()
        .filter((a) => /^(health|alo)-/.test((a as CSSAnimation).animationName ?? "")).length,
  );
  expect(moving).toBe(0);
});
