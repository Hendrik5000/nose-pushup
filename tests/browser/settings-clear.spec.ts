import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

test.beforeEach(async ({ member: page }) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
});

test("a friend is one line with the message; everything else opens with it", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await open(page, "/settings/community");
  const row = page.locator(".social-contact").filter({ hasText: "Mia Sommerfeld-Rautenberg" });
  await expect(row.getByRole("button", { name: /^Nachricht an Mia/ })).toBeVisible();
  const battle = row.getByRole("button", { name: /^Battle mit Mia/ });
  const remove = row.getByRole("button", { name: /^Mia .* entfernen$/ });
  await expect(battle).toBeHidden();
  await expect(remove).toBeHidden();
  expect((await row.boundingBox())!.height).toBeLessThan(90);
  expect(await problems(page)).toEqual([]);

  // Only the closed line leaves them out: opening it by keyboard brings them all.
  await row.getByLabel("Freundesprofil von Mia Sommerfeld-Rautenberg").press("Enter");
  await expect(battle).toBeVisible();
  await expect(remove).toBeVisible();
  await expect(row.getByRole("button", { name: /^Nachricht an Mia/ })).toBeVisible();
  expect(await problems(page)).toEqual([]);
  await remove.click();
  await expect(row.getByRole("button", { name: "Abbrechen" })).toBeVisible();
});

test("the help shows a few tours first, all on request and any by search", async ({
  member: page,
}) => {
  await open(page, "/settings/support");
  await page.getByRole("button", { name: /^Tutorials/ }).click();
  const tours = page.locator(".preferences-tours > li:visible");
  await expect(tours).toHaveCount(4);
  await page.getByRole("searchbox", { name: "Tutorials durchsuchen" }).fill("Marketplace");
  await expect(tours.filter({ hasText: "Marketplace-Tutorial" })).toHaveCount(1);
  await page.getByRole("button", { name: "Tutorialsuche löschen" }).click();
  await page.getByRole("button", { name: /^Alle \d+ Tutorials anzeigen$/ }).click();
  await expect.poll(() => tours.count()).toBeGreaterThan(8);
});

test("the security centre leads everywhere and explains the export on request", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await open(page, "/settings/security");
  for (const [name, href] of [
    ["Mira-Datenfreigaben", /\/settings\/apps\/mira/],
    ["Datenschutz & Freigaben", /\/settings\/privacy/],
    [/KI-Anbieter & Protokoll/, /\/ai$/],
    [/Meine Alo-Daten/, /\/settings\/alo-lokal/],
  ] as const)
    await expect(page.locator("main").getByRole("link", { name })).toHaveAttribute("href", href);
  await page.locator(".settings-fold", { hasText: "Konto-Daten exportieren" }).click();
  const limits = page.getByText(/keine vollständige Kontosicherung/);
  await expect(limits).toBeHidden();
  await page.getByText("Was die Datei enthält").click();
  await expect(limits).toBeVisible();
  expect(await problems(page)).toEqual([]);
});

test("the alarm says how long until it rings", async ({ member: page }) => {
  await open(page, "/alarm");
  await page.clock.setFixedTime(new Date(2026, 11, 29, 22, 48));
  const time = page.getByRole("group", { name: "Uhrzeit" });
  await time.getByRole("spinbutton", { name: "Stunde" }).press("8");
  await time.getByRole("spinbutton", { name: "Stunde" }).press("ArrowDown");
  await expect(time.getByRole("spinbutton", { name: "Stunde" })).toHaveAttribute(
    "aria-valuetext",
    "7 Uhr",
  );
  await expect(page.getByText(/^Klingelt/)).toHaveCount(0);
  await page.getByRole("switch", { name: "Wecker einschalten" }).click();
  await expect(page.getByText("Nach dem Speichern klingelt er in 8 Std. 12 Min.")).toBeVisible();
  await page.getByRole("button", { name: "Wecker speichern" }).click();
  await expect(page.getByText("Gespeichert: täglich 07:00 Uhr · Ein")).toBeVisible();
  await expect(page.getByText("Klingelt in 8 Std. 12 Min.", { exact: true })).toBeVisible();
});

test("devices that could not be loaded offer no dead buttons", async ({ member: page }) => {
  await open(page, "/mira-devices");
  await expect(page.getByRole("button", { name: "Erneut versuchen" })).toBeVisible();
  await expect(page.locator("main button:disabled")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Not-Aus" })).toHaveCount(0);
});
