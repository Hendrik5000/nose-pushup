import type { Page } from "@playwright/test";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

/** A full account without the open battle invitation, whose window lies over every page. */
async function fill(page: Page) {
  const tables = await fillAccount(page);
  // Use the fixture’s recorded calendar day, even when CI crosses midnight.
  // Fixed Date keeps real animation timers running and noon avoids a day boundary.
  const fixtureDay = String(tables.health_entries[0].day);
  const noon = await page.evaluate((day) => new Date(`${day}T12:00:00`).getTime(), fixtureDay);
  await page.clock.setFixedTime(new Date(noon));
  tables.postfach_items = tables.postfach_items.filter(({ kind }) => kind !== "battle_invitation");
}

test("Health shows the day as rings and the week as nights", async ({ member: page }) => {
  await fill(page);
  await page.goto("/health");
  const rings = page.getByRole("list", { name: "Erfasste Tageswerte" });
  await expect(rings.getByRole("listitem")).toHaveCount(3);
  await expect(rings).toContainText(/Schritte\d\.\d{3}\d+ % von 8\.000/);

  // The number counts up, but ends at exactly what was recorded.
  const steps = rings.locator("strong").first();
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

test("past days are bars one can touch, week by week, and a list", async ({ member: page }) => {
  await fill(page);
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/health");
  const past = page.getByRole("region", { name: "Verlauf" });
  const bars = past.getByRole("list").getByRole("button");
  await expect(bars).toHaveCount(7);
  await expect(bars.last()).toHaveAttribute("aria-pressed", "true");

  await bars.nth(2).click();
  await expect(bars.nth(2)).toHaveAttribute("aria-pressed", "true");
  const [day, steps] = (await bars.nth(2).getAttribute("aria-label"))!.split(": ");
  await expect(past).toContainText(`${day}${steps}`);

  await past.getByRole("button", { name: "Schlaf", exact: true }).click();
  await expect(bars.nth(2)).toHaveAttribute("aria-label", new RegExp(`^${day}: \\d,\\d h Schlaf$`));

  await expect(past.getByRole("button", { name: "Eine Woche später" })).toBeDisabled();
  await past.getByRole("button", { name: "Eine Woche früher" }).click();
  await expect(past).not.toContainText("Letzte 7 Tage");
  await past.getByRole("button", { name: "Eine Woche später" }).click();
  await expect(past).toContainText("Letzte 7 Tage");

  await past.getByText(/^Alle \d+ Tage als Liste$/).click();
  await expect(
    past.getByRole("list", { name: "Gesundheitsverlauf nach Tagen" }).getByRole("listitem"),
  ).toHaveCount(60);
});

test("without any value Health says so and leads to writing one down", async ({ member: page }) => {
  await page.goto("/health");
  await expect(page.getByRole("heading", { name: "Wie geht es dir heute?" })).toBeVisible();
  await expect(page.getByText(/Für heute ist noch nichts erfasst/)).toBeVisible();
  await page.getByRole("button", { name: "Werte erfassen" }).click();
  await expect(page.locator("#health-entry").getByLabel("Schritte")).toBeVisible();
});
