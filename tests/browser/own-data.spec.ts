import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { connectMira, fillMira } from "./filled-mira";
import { expect, test } from "./fixtures";

/** Picks something from the menu of the area Mira. */
async function menu(page: Page, name: string) {
  await page.getByRole("button", { name: "Bereichsmenü einblenden" }).click();
  await page.getByRole("button", { name }).click();
}
/** What the test account's friends want would lie on top of the page. */
async function fill(page: Page) {
  const tables = await fillAccount(page);
  tables.postfach_items = tables.postfach_items.filter(({ kind }) => kind !== "battle_invitation");
}
const widgetsOpen = (page: Page) =>
  page.getByText("Fortschritt und Widgets").filter({ visible: true }).click();
const stored = (page: Page) => page.evaluate(() => JSON.stringify({ ...localStorage }));

test("a temporary Mira chat is kept nowhere and ends when it is left", async ({ member: page }) => {
  const requests = await fillMira(page, () => "Nur für diesen Moment.");
  await page.addInitScript(() => {
    const owner = "00000000-0000-4000-8000-000000000001";
    localStorage.setItem(`alo-mira-memory-enabled-v1:${owner}`, "1");
    localStorage.setItem(
      `alo-mira-memory-notes-v1:${owner}`,
      JSON.stringify([{ id: "n", text: "Ich mag Segelboote", createdAt: "", source: "manual" }]),
    );
  });
  await page.goto("/ai");
  const field = page.getByRole("textbox", { name: "Deine Frage an Mira" });
  await expect(field).toBeVisible();
  await connectMira(page);
  await menu(page, "Temporärer Chat");
  await expect(page.getByText(/Alo speichert ihn nicht/)).toBeVisible();
  await field.fill("Was ist ein Geheimwort wie Zauberkiesel?");
  await page.getByRole("button", { name: "Nachricht senden" }).click();
  await expect(page.getByText("Nur für diesen Moment.").first()).toBeVisible();
  expect(requests[0].systemExtra).not.toContain("Segelboote");

  // Changes from another device must not close it.
  await page.evaluate(() => window.dispatchEvent(new Event("alo-remote-applied")));
  await expect(page.getByText("Nur für diesen Moment.").first()).toBeVisible();
  await field.fill("Noch ein Zauberkiesel");
  await page.waitForTimeout(700);
  expect(await stored(page)).not.toContain("Zauberkiesel");
  expect(await stored(page)).not.toContain("Nur für diesen Moment");

  await page.reload();
  await expect(field).toBeVisible();
  await expect(page.getByText("Nur für diesen Moment.")).toHaveCount(0);
  await expect(field).toHaveValue("");
});

test("a search result in Mira's chats opens the message itself", async ({ member: page }) => {
  await fillMira(page);
  await page.goto("/ai");
  await expect(page.getByRole("textbox", { name: "Deine Frage an Mira" })).toBeVisible();
  await connectMira(page);
  await menu(page, "Gesprächsverlauf");
  await page.getByLabel("Gespeicherte Chats durchsuchen").fill("Kapitel");
  await page.getByRole("button", { name: /^Geschichten/ }).click();
  const hit = page.locator(".mi-turn[data-found]");
  await expect(hit).toHaveText(/Noch ein Kapitel/);
  await expect(hit).toBeInViewport();
});

test("the overview layout can be saved, reset and brought back", async ({ member: page }) => {
  await fill(page);
  await open(page, "/training");
  await widgetsOpen(page);
  const widgets = () =>
    page
      .locator("[data-widget-id]")
      .evaluateAll((all) => all.map((one) => one.getAttribute("data-widget-id")));
  await page.getByRole("button", { name: "Übersicht anpassen" }).click();
  const before = await widgets();
  await page
    .getByRole("button", { name: / entfernen$/ })
    .first()
    .click();
  const mine = await widgets();
  expect(mine).toHaveLength(before.length - 1);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Layout sichern" }).click();
  const text = readFileSync(await (await download).path(), "utf8");
  const buffer = Buffer.from(text);
  await page.getByRole("button", { name: "Standard", exact: true }).click();
  expect(await widgets()).not.toEqual(mine);

  const file = page.getByLabel("Layout-Datei auswählen");
  const type = { name: "layout.json", mimeType: "application/json" };
  await file.setInputFiles({ ...type, buffer: Buffer.from("{}") });
  await expect(page.getByText(/keine gültige Alo-Layout-Datei/)).toBeVisible();
  expect(await widgets()).not.toEqual(mine);
  await file.setInputFiles({ ...type, buffer });
  await expect.poll(widgets).toEqual(mine);
  await page.reload();
  await widgetsOpen(page);
  await expect.poll(widgets).toEqual(mine);
});

test("earlier seasons and personal bests are there", async ({ member: page }) => {
  await fill(page);
  await page.route("**/rest/v1/season_scores?*seasons*inner*", (route) =>
    route.fulfill({
      json: [
        {
          points: 890,
          league: "silver",
          seasons: { id: "past", name: "Herbst am Hafen", ends_on: "2026-11-30" },
        },
      ],
      headers: { "access-control-allow-origin": "*" },
    }),
  );
  await open(page, "/season");
  await page.getByText("Frühere Saisons (1)").click();
  await expect(page.getByText("Herbst am Hafen")).toBeVisible();
  await expect(page.getByText("890 Punkte")).toBeVisible();
  expect(await problems(page)).toEqual([]);
  await open(page, "/training");
  await widgetsOpen(page);
  await page.getByRole("button", { name: "Übersicht anpassen" }).click();
  await page.getByRole("button", { name: "+ Widget" }).click();
  await page.getByRole("button", { name: /^Verlauf/ }).click();
  await page.getByRole("button", { name: "Fertig" }).click();
  const bests = page.getByText("Frühere Bestwerte");
  await bests.scrollIntoViewIfNeeded();
  await bests.click();
  await expect(page.getByRole("combobox", { name: "Bestwerte nach Übung" })).toBeVisible();
  expect(await problems(page)).toEqual([]);
});

test("all other devices are signed out only after a clear yes", async ({ member: page }) => {
  await fill(page);
  const calls: string[] = [];
  await page.route("**/auth/v1/logout**", (route) => {
    calls.push(new URL(route.request().url()).search);
    return route.fulfill({ status: 204 });
  });
  await open(page, "/settings/security");
  await page.getByText("Geräte & Sitzungen").click();
  await page.getByRole("button", { name: "Andere Geräte abmelden" }).click();
  expect(calls).toEqual([]);
  await page.getByRole("button", { name: "Ja, andere abmelden" }).click();
  await expect(page.getByText(/Andere Geräte sind abgemeldet/)).toBeVisible();
  expect(calls).toEqual(["?scope=others"]);
  await page.reload();
  await page.getByText("Geräte & Sitzungen").click();
  await expect(page.getByRole("button", { name: "Andere Geräte abmelden" })).toBeVisible();
});

test("a routine shows its steps first, runs once a day and can be taken back", async ({
  member: page,
}) => {
  const openRoutines = async () => {
    await page.goto("/tools");
    await page.getByRole("button", { name: "Tagesübersicht öffnen", exact: true }).click();
    await page.getByText("Automationen", { exact: true }).click();
  };
  await openRoutines();
  await page.getByRole("textbox", { name: "Name der Automation" }).fill("Guter Morgen");
  await page.getByRole("textbox", { name: "Schritt 1: Text" }).fill("Wasser trinken");
  await page.getByRole("button", { name: "Weiterer Schritt" }).click();
  await page.getByRole("combobox", { name: "Schritt 2: Aktion" }).selectOption("capture");
  await page.getByRole("textbox", { name: "Schritt 2: Text" }).fill("Gedanke des Tages");
  await page.getByRole("button", { name: "Schritte prüfen" }).click();
  const check = page.getByRole("region", { name: "Automation prüfen" });
  await expect(check).toContainText("Aufgaben: Aufgabe anlegen „Wasser trinken“");
  await expect(check).toContainText("Schnellablage: Notiz anlegen „Gedanke des Tages“");
  expect(await stored(page)).not.toContain("Wasser trinken");
  await page.getByRole("button", { name: "Automation aktivieren" }).click();
  await openRoutines();
  const routine = page.getByRole("article", { name: "Guter Morgen" });
  await routine.getByText("Verlauf (1)").click();
  await expect(routine.getByText(/2 angelegt/)).toBeVisible();
  const task = page.getByRole("checkbox", { name: "Wasser trinken erledigt" });
  await expect(task).toBeVisible();
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await problems(page)).toEqual([]);
  }
  await routine.getByRole("button", { name: "Letzte Ausführung zurücknehmen" }).click();
  await expect(task).toHaveCount(0);
  await routine.getByRole("button", { name: "Pausieren" }).click();
  await expect(routine.getByText(/Pausiert/)).toBeVisible();
});

for (const scheme of ["light", "dark"] as const)
  test(`an own game challenge starts at zero, gives no XP and stays (${scheme})`, async ({
    member: page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.addInitScript((mode) => localStorage.setItem("alo-theme-mode", mode), scheme);
    await open(page, "/games");
    await page.getByText("Neue Challenge").click();
    await page.getByRole("combobox", { name: "Spiel" }).selectOption({ label: "Alo Schach" });
    await page.getByRole("spinbutton", { name: "Runden" }).fill("0");
    const start = page.getByRole("button", { name: "Challenge starten" });
    await expect(start).toBeDisabled();
    await page.getByRole("spinbutton", { name: "Runden" }).fill("3");
    await start.click();
    await start.hover();
    await expect(page.getByText("Alo Schach: 0 von 3")).toBeVisible();
    await expect(page.getByText(/keine XP/)).toBeVisible();
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await problems(page)).toEqual([]);
    }
    await page.reload();
    await expect(page.getByText("Alo Schach: 0 von 3")).toBeVisible();
  });
