import { expect } from "@playwright/test";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { test } from "./fixtures";

test("ticking a set starts the break, and the last tick can be taken back", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  await page.setViewportSize({ width: 320, height: 720 });
  await open(page, "/programs");
  const main = page.locator("main:visible");
  const sets = main.getByRole("group", { name: "Sätze abhaken" }).getByRole("button");
  await expect(sets).toHaveCount(4);
  await sets.nth(0).click();
  await expect(sets.nth(0)).toHaveAttribute("aria-pressed", "true");
  const rest = main.getByRole("button", { name: /^Noch \d+ s/ });
  await expect(rest).toBeVisible();
  await rest.click();
  await expect(main.getByRole("button", { name: "Pause · 90 s" })).toBeVisible();
  await sets.nth(0).click();
  await expect(sets.nth(0)).toHaveAttribute("aria-pressed", "false");

  // All sets done: nothing left to rest for, and nothing was saved behind the user's back.
  await sets.nth(3).click();
  await expect(main.getByRole("status").filter({ hasText: "Alle Sätze geschafft" })).toHaveCount(1);
  await expect(rest).toHaveCount(0);
  expect(tables.user_program_days).toHaveLength(5);

  await main.getByRole("button", { name: "Tag erledigt" }).click();
  await expect(main.getByRole("button", { name: /^Tag 6, Push, erledigt/ })).toBeVisible();
  expect(tables.user_program_days).toHaveLength(6);
  expect(tables.user_programs[0].current_day).toBe(7);
});

test("a day is skipped from the menu, by keyboard", async ({ member: page }) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  await open(page, "/programs");
  await page.getByRole("button", { name: "Mehr zum Programm" }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: "Tag überspringen" }).press("Enter");
  await expect(page.getByRole("button", { name: /^Tag 7,/ })).toHaveAttribute(
    "aria-current",
    "date",
  );
  expect(tables.user_program_days).toHaveLength(5);
});

test("a plan can be read before it starts", async ({ member: page }) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  tables.user_programs = [];
  await open(page, "/programs");
  const card = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name: "Starter 14" }) });
  await card.getByText("Plan ansehen").click();
  await expect(card.getByText("Maximaltest")).toBeVisible();
  expect(tables.user_programs).toHaveLength(0);
  await card.getByRole("button", { name: "Starter 14 starten" }).click();
  await expect(page.getByRole("region", { name: "Starter 14, läuft gerade" })).toBeVisible();
  expect(tables.user_programs).toHaveLength(1);
});

test("a calisthenics path shows what is done, what comes now and what opens later", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  tables.profiles[0].personal_bests = { cali_planche_lean: 34 };
  await open(page, "/calisthenics");
  const way = page.getByRole("region", { name: "Weg: Planche" });
  const steps = way.getByRole("listitem");
  await expect(steps.nth(0)).toContainText("Gemeistert");
  await expect(steps.nth(1)).toContainText("Heute empfohlen");
  await expect(steps.nth(1).getByRole("link")).toHaveAttribute(
    "href",
    "/cali-workout/cali_pseudo_pushup",
  );
  await expect(steps.nth(5).getByRole("link")).toHaveCount(0);
  await page.getByRole("button", { name: /^Front Lever/ }).click();
  await expect(page.getByRole("region", { name: "Weg: Front Lever" })).toBeVisible();
});

test("a new round does not inherit set ticks from the previous round", async ({ member: page }) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  tables.user_programs = [];
  await open(page, "/programs");
  const start = page.getByRole("button", { name: "Starter 14 starten" });
  await start.click();
  const sets = page.getByRole("group", { name: "Sätze abhaken" }).getByRole("button");
  await sets.first().click();
  await expect(sets.first()).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Mehr zum Programm" }).click();
  await page.getByRole("menuitem", { name: "Programm beenden" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Beenden", exact: true }).click();
  await expect(start).toBeVisible();
  await start.click();
  await expect(sets.first()).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: /^Noch \d+ s/ })).toHaveCount(0);
});

for (const [width, design, scheme] of [
  [320, "soft", "light"],
  [390, "performance", "dark"],
  [1280, "soft", "dark"],
] as const)
  test(`one compact programme view with active workout first (${width}px, ${design})`, async ({
    member: page,
  }) => {
    const tables = await fillAccount(page);
    tables.postfach_items = [];
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.addInitScript(
      ([style, mode]) => {
        localStorage.setItem("np-design-style", style);
        localStorage.setItem("alo-theme-mode", mode);
      },
      [design, scheme],
    );
    await page.setViewportSize({ width, height: 900 });
    await open(page, "/programs");
    const main = page.locator("main:visible");
    await expect(main.getByRole("heading", { name: "Programme", level: 1 })).toHaveCount(1);
    await expect(main.getByRole("link", { name: "Zur Alo-Startseite" })).toBeVisible();
    await expect(main.getByRole("navigation", { name: "Trainingsnavigation" })).toHaveCount(0);
    const run = main.getByRole("region", { name: "Starter 14, läuft gerade" });
    const choice = main.locator(".program-choice");
    await expect(run).toBeVisible();
    await expect(choice).toBeVisible();
    const [headerBox, runBox, choiceBox] = await Promise.all([
      main.locator(".alo-page-header").boundingBox(),
      run.boundingBox(),
      choice.boundingBox(),
    ]);
    expect(runBox!.y - headerBox!.y - headerBox!.height).toBeLessThan(48);
    if (width >= 1200) {
      expect(Math.abs(runBox!.y - choiceBox!.y)).toBeLessThan(8);
      expect(runBox!.x + runBox!.width).toBeLessThan(choiceBox!.x);
    } else {
      expect(choiceBox!.y).toBeGreaterThan(runBox!.y);
      expect(runBox!.x + runBox!.width).toBeLessThanOrEqual(width);
    }
    expect(await problems(page)).toEqual([]);
  });

test("the programme catalogue reports that it is empty instead of displaying a blank page", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  tables.user_programs = [];
  tables.programs = [];
  await open(page, "/programs");
  await expect(page.getByText("Keine Trainingsprogramme verfügbar.")).toBeVisible();
  await expect(page.locator(".program-run, .program-cards")).toHaveCount(0);
});
