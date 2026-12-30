import type { Page } from "@playwright/test";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const week = (page: Page) => page.getByRole("list", { name: "Trainings der Woche nach Tag" });
const entries = (page: Page) => page.getByRole("button", { name: /Uhr, löschen$/ });

const accounts = new WeakMap<Page, Awaited<ReturnType<typeof fillAccount>>>();

test.beforeEach(async ({ member: page }) => {
  const account = await fillAccount(page);
  account.postfach_items = [];
  accounts.set(page, account);
});

test("the history filters by exercise, by day and by search", async ({ member: page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await open(page, "/settings/history");
  await expect(week(page).getByRole("button")).toHaveCount(7);
  expect(await problems(page)).toEqual([]);

  const plank = page.getByRole("button", { name: /^Plank \d/ });
  await plank.click();
  await expect(plank).toHaveAttribute("aria-pressed", "true");
  for (const name of await entries(page).evaluateAll((all) =>
    all.map((one) => one.getAttribute("aria-label")),
  ))
    expect(name).toMatch(/^Plank von /);
  await page.getByRole("button", { name: /^Alle \d/ }).click();

  const today = week(page).getByRole("button").last();
  await today.click();
  await expect(today).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { level: 4 })).toHaveText(["Heute"]);
  await page.getByRole("button", { name: "Filter zurücksetzen" }).click();
  await expect(page.getByRole("heading", { level: 4 })).toHaveCount(4);

  await page.getByRole("button", { name: "Eine Woche früher" }).click();
  await expect(page.getByRole("button", { name: "Eine Woche später" })).toBeEnabled();

  const search = page.getByRole("searchbox", { name: "Geladene Trainings durchsuchen" });
  await search.fill("kniebeugen");
  await expect(entries(page).first()).toHaveAccessibleName(/^Kniebeugen von /);
  await search.fill("gibt es nicht");
  await expect(page.getByText(/^Keine passenden Einheiten/)).toBeVisible();
  await expect(entries(page)).toHaveCount(0);
});

test("the week controls follow the visible week after filtering", async ({ member: page }) => {
  const account = accounts.get(page)!;
  // Keep the full seeded account and put only its Plank sessions on the newest training day.
  const today = account.workouts[0].created_at;
  for (const row of account.workouts) {
    if (row.exercise_id === "plank") row.created_at = today;
  }
  await open(page, "/settings/history", async () => {
    await expect(week(page).getByRole("button")).toHaveCount(7);
  });
  const older = page.getByRole("button", { name: "Eine Woche früher" });
  const newer = page.getByRole("button", { name: "Eine Woche später" });
  await older.click();
  await expect(newer).toBeEnabled();

  await page.getByRole("button", { name: /^Plank \d/ }).click();
  await expect(older).toBeDisabled();
  await expect(newer).toBeDisabled();
  await expect(page.getByText(/^in den letzten 7 Tagen/)).toBeVisible();
  await expect(week(page).getByRole("button").last()).toHaveAccessibleName(/Sek\./);
});

test("a workout is deleted only after the question in its row", async ({ member: page }) => {
  const deleted: string[] = [];
  await page.route("**/rest/v1/workouts?*", async (route) => {
    if (route.request().method() !== "DELETE") return route.fallback();
    const id = new URL(route.request().url()).searchParams.get("id")!.replace("eq.", "");
    deleted.push(id);
    await route.fulfill({ json: [{ id }], headers: { "access-control-allow-origin": "*" } });
  });
  await open(page, "/settings/history");
  const first = entries(page).first();
  await expect(first).toBeVisible();
  const name = (await first.getAttribute("aria-label"))!;
  await first.click();
  await expect(page.getByRole("button", { name: "Behalten" })).toBeFocused();
  await page.getByRole("button", { name: "Behalten" }).click();
  await expect(first).toBeFocused();
  await expect(page.getByText("Für immer löschen?")).toHaveCount(0);
  expect(deleted).toEqual([]);

  await first.click();
  await page.getByRole("button", { name: "Löschen", exact: true }).click();
  await expect(page.getByText("Training gelöscht.")).toBeVisible();
  await expect(page.getByRole("button", { name, exact: true })).toHaveCount(0);
  expect(deleted).toHaveLength(1);
});

test("Training leads to the same history", async ({ member: page }) => {
  await open(page, "/training");
  await page.getByRole("link", { name: "Trainingsverlauf" }).click();
  await expect(page).toHaveURL(/\/settings\/history$/);
  await expect(week(page)).toBeVisible();
});

test("the coach shows the next training and how far the level is", async ({ member: page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await open(page, "/settings/training");
  await expect(page.getByRole("progressbar", { name: /^Fortschritt in Level/ })).toBeVisible();
  expect(await problems(page)).toEqual([]);
  await page.getByRole("link", { name: "Jetzt starten" }).click();
  await expect(page).toHaveURL(/\/workout\/\w+\?.*sets=3/);
});

test("the coach claims nothing about workouts it could not load", async ({ member: page }) => {
  let broken = true;
  await page.route("**/rest/v1/workouts?*", (route) =>
    broken ? route.fulfill({ status: 500, json: { message: "down" } }) : route.fallback(),
  );
  await open(page, "/settings/training");
  await expect(page.getByText("Dein Coach konnte nicht geladen werden.")).toBeVisible();
  await expect(page.getByText("Noch keine Trainingsgrundlage")).toHaveCount(0);
  broken = false;
  await page.getByRole("button", { name: "Erneut versuchen" }).first().click();
  await expect(page.getByRole("link", { name: "Jetzt starten" })).toBeVisible();
});

test("two workouts stand next to each other and say what changed", async ({ member: page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, "/settings/history");
  await page.locator("summary", { hasText: "Einheiten vergleichen" }).click();
  const review = page.locator(".training-review");
  const first = review.getByRole("combobox", { name: "Ausgangspunkt" });
  const second = review.getByRole("combobox", { name: "Vergleich" });
  await expect(review.getByRole("status")).toHaveText(
    /(mehr|weniger) als beim Ausgangspunkt|gleich viel/,
  );
  expect((await first.boundingBox())!.y).toBe((await second.boundingBox())!.y);
  const other = await second.locator("option", { hasText: "Plank" }).first().getAttribute("value");
  await second.selectOption(other!);
  await expect(review.getByRole("status")).toContainText("nur für dieselbe Übung");
  await expect(review.getByRole("listitem").filter({ hasText: "Brust" })).toContainText(
    /\d+ von \d+/,
  );
});
