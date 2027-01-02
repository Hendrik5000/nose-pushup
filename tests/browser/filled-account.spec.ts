import type { Page } from "@playwright/test";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const day = 86_400_000;
const at = (daysAgo: number) => new Date(Date.now() - daysAgo * day).toISOString();

const training = (exercise_id: string, count: number, daysAgo = 0) => ({
  id: crypto.randomUUID(),
  user_id: "00000000-0000-4000-8000-000000000001",
  exercise_id,
  count,
  duration_ms: 60_000,
  created_at: at(daysAgo),
});

/** A full account without the open battle invitation, whose window lies over every page. */
async function fill(page: Page) {
  const tables = await fillAccount(page);
  tables.postfach_items = tables.postfach_items.filter(({ kind }) => kind !== "battle_invitation");
  return tables;
}

/** The "Dein Tag" card of the dashboard. */
const today = (page: Page) => page.getByRole("region", { name: "Deine Kennzahlen heute" });

test("start page and training count the same push-ups towards the daily goal", async ({
  member: page,
}) => {
  const tables = await fill(page);
  tables.workouts = [training("pushup", 12), training("plank", 90), training("squat", 30)];
  // What the server adds up per day mixes all exercises and must not appear as the goal.
  tables.daily_stats = [
    { user_id: tables.workouts[0].user_id, day: at(0).slice(0, 10), total_reps: 132 },
  ];

  await open(page, "/dashboard");
  await expect(today(page)).toContainText("12 / 40");
  await expect(today(page)).toContainText("30 %");
  await expect(today(page).locator(".alo-stat-card")).toHaveCount(3);
  const weekly = page.locator('dl[aria-label="Wochen-Kennzahlen"]');
  await expect(weekly.locator(".alo-stat-card")).toHaveCount(3);
  await expect(weekly.locator(".alo-stat-card").first()).toContainText("12 Wdh.");
  await expect(page.getByRole("img", { name: /^Wochen-Volumen: 12 Wiederholungen/ })).toBeVisible();

  await open(page, "/training");
  await expect(
    page.getByText("28 Wiederholungen bis zum Tagesziel").filter({ visible: true }),
  ).toBeVisible();
  const main = page.locator("main:visible");
  await expect(main.getByRole("navigation", { name: "Trainingsnavigation" })).toHaveCount(0);
  const links = main.getByRole("navigation", { name: "Trainingsbereiche" });
  await expect(links.getByRole("link", { name: "Programme" })).toHaveAttribute("href", "/programs");
  await expect(links.getByRole("link", { name: "Alle Übungen" })).toHaveAttribute(
    "href",
    "/exercises",
  );
  await expect(links.getByRole("link", { name: "Coach" })).toHaveAttribute("href", "/coach");
});

for (const design of ["liquid", "performance"]) {
  test(`training focus links stay accessible at twice the text size (${design})`, async ({
    member: page,
  }) => {
    await fill(page);
    await page.addInitScript((style) => localStorage.setItem("np-design-style", style), design);
    await page.setViewportSize({ width: 320, height: 800 });
    await open(page, "/training");
    await page.addStyleTag({ content: '* { font-family: "DejaVu Sans" !important; }' });
    await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
    const nav = page.locator("main:visible").getByRole("navigation", { name: "Trainingsbereiche" });
    await expect(nav.getByRole("link")).toHaveCount(5);
    for (const link of await nav.getByRole("link").all()) {
      await expect(link).toBeVisible();
      await expect
        .poll(() => link.evaluate((node) => node.scrollWidth - node.clientWidth))
        .toBeLessThanOrEqual(1);
    }
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      )
      .toBeLessThanOrEqual(0);
  });
}

test("a new daily goal is saved and shows everywhere at once", async ({ member: page }) => {
  const tables = await fill(page);
  tables.workouts = [training("pushup", 12)];
  await open(page, "/training");
  await page.getByText("Fortschritt und Widgets").filter({ visible: true }).click();
  await expect(today(page)).toContainText("12 / 40");

  const change = page.getByRole("button", { name: "Tagesziel ändern" });
  const goal = page.getByRole("textbox", { name: "Liegestütze pro Tag" });
  await change.click();
  await expect(goal).toBeFocused();
  await goal.fill("1000");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("von 5 bis 500");
  expect(tables.profiles[0].daily_goal).toBe(40);

  await goal.fill("42");
  await page.getByRole("button", { name: "Mehr" }).click();
  await expect(goal).toHaveValue("45");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(change).toBeFocused();
  expect(tables.profiles[0].daily_goal).toBe(45);
  await expect(
    page.getByText("33 Wiederholungen bis zum Tagesziel").filter({ visible: true }),
  ).toBeVisible();
  await expect(today(page)).toContainText("12 / 45");

  await change.click();
  await goal.fill("90");
  await page.keyboard.press("Escape");
  await expect(change).toBeFocused();
  expect(tables.profiles[0].daily_goal).toBe(45);
});

test("a run of training days that has ended is no longer shown as running", async ({
  member: page,
}) => {
  const tables = await fill(page);
  Object.assign(tables.profiles[0], {
    current_streak: 12,
    last_workout_date: at(5).slice(0, 10),
    streak_freezes: 1,
  });
  tables.workouts = [training("pushup", 20, 5)];
  await open(page, "/dashboard");
  await expect(today(page)).toContainText("Serie—");
  await expect(page.getByText("12 Tage")).toHaveCount(0);

  Object.assign(tables.profiles[0], { last_workout_date: at(1).slice(0, 10) });
  await open(page, "/dashboard");
  await expect(today(page)).toContainText("12 Tage");
});

test("an invitation does not open over a running training", async ({ member: page }) => {
  await fillAccount(page);
  const invitation = page.getByRole("dialog", { name: "Battle-Einladung" });
  // The nose taps the screen here and would answer it.
  await open(page, "/workout/pushup");
  await page.waitForTimeout(1_500);
  await expect(invitation).toHaveCount(0);

  await open(page, "/training");
  await expect(invitation).toBeVisible();
});

const pages = [
  "/dashboard",
  "/training",
  "/programs",
  "/exercises",
  "/workout/pushup",
  "/workout/plank",
  "/calisthenics",
  "/cali-workout/cali_planche_lean",
  "/coach",
  "/run",
  "/health",
  "/battle",
  "/battle-league",
  "/leaderboard",
  "/season",
  "/clubs",
  "/postfach",
  "/profile",
  "/settings/training",
  "/settings/history",
];

test("push-ups can be counted with the keyboard as well", async ({ member: page }) => {
  await fill(page);
  await open(page, "/workout/pushup");
  // The name carries the count, so that it is read out.
  const surface = page.getByRole("button", { name: /^Liegestütze · Nase 0/ });
  await surface.focus();
  await page.keyboard.press("Enter");
  const counted = page.getByRole("button", { name: /^Liegestütze · Nase [1-9]/ });
  // Presses during "Los in 3 …" are ignored; afterwards each one counts.
  await expect(async () => {
    await page.keyboard.press("Enter");
    await expect(counted).toBeFocused({ timeout: 700 });
  }).toPass();
  const before = Number((await counted.textContent())?.match(/\d+/)?.[0]);
  await page.waitForTimeout(800);
  await counted.click();
  // A touch sends both events and still counts once.
  await expect(counted).toHaveAccessibleName(new RegExp(`Nase ${before + 1}\\b`));
});

/** Buttons, links and texts that stick out of their card or out of the screen. */
const sticksOut = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("main :is(a, button, h1, h2, h3, p, li, dd, strong)")].flatMap(
      (element) => {
        const { left, right, width } = element.getBoundingClientRect();
        if (!width || !element.checkVisibility()) return [];
        for (
          let box = element.parentElement;
          box && box !== document.body;
          box = box.parentElement
        ) {
          const style = getComputedStyle(box);
          if (/auto|scroll/.test(style.overflowX)) return [];
          const card = /^(SECTION|ARTICLE|LI|MAIN|FIELDSET|DETAILS)$/.test(box.tagName);
          const edge = box.getBoundingClientRect();
          if (card && edge.width && (right > edge.right + 1 || left < edge.left - 1))
            return [`${element.tagName} ${element.textContent?.trim().slice(0, 40)}`];
        }
        return [];
      },
    ),
  );

for (const width of [320, 390])
  test(`long names and full lists fit a phone of ${width} px`, async ({ member: page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width, height: 844 });
    await fill(page);
    for (const path of pages) {
      await open(page, path);
      // Closed parts can hide what does not fit.
      await page.evaluate(() =>
        document.querySelectorAll("main details").forEach((part) => part.setAttribute("open", "")),
      );
      await expect
        .soft(async () => {
          expect(await sticksOut(page), path).toEqual([]);
          const extra = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          );
          expect(extra, path).toBeLessThanOrEqual(0);
        })
        .toPass({ timeout: 5_000 });
    }
  });

/** Pages that the sport look shows in its own way. */
const sportPages = [
  "/training",
  "/programs",
  "/exercises",
  "/calisthenics",
  "/coach",
  "/run",
  "/health",
  "/battle",
  "/clubs",
];

for (const scheme of ["light", "dark"] as const)
  for (const { look, style, list } of [
    { look: ", 1/2", style: "hig", list: pages.filter((_, index) => index % 2 === 0) },
    { look: ", 2/2", style: "hig", list: pages.filter((_, index) => index % 2 === 1) },
    { look: " in the sport look", style: "performance", list: sportPages },
  ])
    test(`pages full of data stay readable and named${look} (${scheme})`, async ({
      member: page,
    }) => {
      test.setTimeout(150_000);
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.addInitScript(
        ([mode, design]) => {
          localStorage.setItem("alo-theme-mode", mode);
          localStorage.setItem("np-theme", "glacier");
          localStorage.setItem("np-design-style", design);
        },
        [scheme, style],
      );
      await fill(page);
      for (const path of list) {
        let found: string[] = [];
        await open(page, path, async () => {
          await page.evaluate(() =>
            document
              .querySelectorAll("main details")
              .forEach((part) => part.setAttribute("open", "")),
          );
          found = await problems(page);
        });
        expect.soft(found, path).toEqual([]);
      }
    });
