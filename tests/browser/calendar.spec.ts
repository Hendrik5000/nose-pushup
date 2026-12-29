import type { Page } from "@playwright/test";
import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

async function openDay(page: Page) {
  (await fillAccount(page)).postfach_items = [];
  await open(page, "/tools");
  await page.getByRole("button", { name: /Tagesübersicht/ }).click();
  const calendar = page.getByRole("region", { name: "Persönlicher Kalender" });
  await expect(calendar).toBeVisible();
  return calendar;
}
async function addEntry(page: Page, title: string, time: string) {
  await page.getByRole("button", { name: "Neuer Termin" }).click();
  await page.getByRole("textbox", { name: "Neuer Termin" }).fill(title);
  await page.getByLabel("Uhrzeit").fill(time);
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
}

test("an entry moves to another day with a finger, and back with one tap", async ({
  member: page,
}) => {
  const calendar = await openDay(page);
  await addEntry(page, "Zahnarzt", "15:30");
  const entry = calendar.getByRole("button", { name: "Zahnarzt um 15:30 bearbeiten" });
  await expect(entry).toBeVisible();
  const days = calendar.locator(".alo-calendar-days > button");
  const chosen = await days.evaluateAll((all) =>
    all.findIndex((one) => one.getAttribute("aria-pressed") === "true"),
  );
  const target = days.nth(chosen === 0 ? 2 : 0);
  const grip = calendar.locator(".alo-calendar-list .alo-calendar-grip");
  await grip.scrollIntoViewIfNeeded();
  const from = (await grip.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(to.x + 10, to.y + 40, { steps: 6 });
  await page.mouse.move(to.x + 20, to.y + 30, { steps: 3 });
  await expect(target).toHaveAttribute("data-over", "true");
  await page.mouse.up();
  await expect(entry).toHaveCount(0);
  await expect(target).toHaveAccessibleName(/1 Eintrag/);
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(entry).toBeVisible();
});

test("the day view moves an entry with the arrow keys", async ({ member: page }) => {
  const calendar = await openDay(page);
  await addEntry(page, "Lernen", "10:00");
  await calendar.getByRole("button", { name: "Tag", exact: true }).click();
  await calendar.getByRole("button", { name: "Lernen um 10:00" }).press("ArrowDown");
  await expect(calendar.getByRole("button", { name: "Lernen um 10:15" })).toBeVisible();
  await calendar.getByRole("button", { name: "Termin um 08:00" }).click();
  await expect(calendar.getByLabel("Uhrzeit")).toHaveValue("08:00");
});

test("the month shows whole weeks and moves by month", async ({ member: page }) => {
  const calendar = await openDay(page);
  await calendar.getByRole("button", { name: "Monat", exact: true }).click();
  const days = calendar.locator(".alo-calendar-days > button");
  expect((await days.count()) % 7).toBe(0);
  const before = await calendar.getByRole("heading").first().textContent();
  await calendar.getByRole("button", { name: "Monat danach" }).click();
  await expect(calendar.getByRole("heading").first()).not.toHaveText(before!);
  await calendar.getByRole("button", { name: "Heute", exact: true }).click();
  await expect(calendar.getByRole("heading").first()).toHaveText(before!);
});

test("tasks are sorted into today, soon and later, and a deleted one comes back", async ({
  member: page,
}) => {
  await openDay(page);
  const add = async (title: string, due?: string) => {
    await page.getByRole("textbox", { name: "Neue Aufgabe" }).fill(title);
    if (due) await page.getByRole("button", { name: due, exact: true }).last().click();
    await page.getByRole("button", { name: "Aufgabe speichern" }).click();
    await expect(page.getByRole("checkbox", { name: `${title} erledigt` })).toBeVisible();
  };
  await add("Keller aufräumen");
  await add("Buch zurückgeben", "Morgen");
  await add("Müll rausbringen", "Heute");
  const groups = page.locator(".alo-task-group");
  for (const [index, name] of ["Heute", "Bald", "Später"].entries())
    await expect(groups.filter({ hasText: name }).first(), `${index}`).toBeVisible();
  const card = page.locator("article", { hasText: "Keller aufräumen" }).last();
  await card.getByText("Details & Einstellungen").click();
  await card.getByRole("button", { name: "Aufgabe löschen" }).click();
  await expect(page.getByRole("checkbox", { name: "Keller aufräumen erledigt" })).toHaveCount(0);
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(page.getByRole("checkbox", { name: "Keller aufräumen erledigt" })).toBeVisible();
});
