import { expect, test } from "./fixtures";

for (const width of [320, 1280]) {
  test("tools stand in groups, the last ones come first at " + width, async ({ member: page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/tools");
    const list = page.getByRole("navigation", { name: "Alo-Werkzeuge" });
    await expect(list.getByRole("heading", { level: 2 })).toHaveText([
      "Spielen und wachsen",
      "Alltag",
      "Merken und finden",
      "Schule und Lernen",
      "Training und Körper",
      "Dateien und Gerät",
    ]);
    await expect(list.getByRole("button")).toHaveCount(40);

    // A studio has an address of its own, so the back button leads back to the list.
    await list.getByRole("button", { name: "Kochbuch öffnen", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Kochbuch" })).toBeFocused();
    await expect(page).toHaveURL(/studio=recipes/);
    await page.goBack();
    await expect(page.getByRole("heading", { level: 1, name: "Werkzeuge" })).toBeVisible();

    await list.getByRole("button", { name: "QR und Barcode öffnen", exact: true }).click();
    await page.getByRole("button", { name: "Zurück zu den Werkzeugen" }).click();
    await expect(page).not.toHaveURL(/studio=/);
    const last = list.getByRole("region", { name: "Zuletzt benutzt" });
    await expect(last.getByRole("button").first()).toHaveAccessibleName(
      "QR und Barcode wieder öffnen",
    );
    await expect(last.getByRole("button").nth(1)).toHaveAccessibleName("Kochbuch wieder öffnen");

    // Searching shows what fits, with its explanation, and nothing twice.
    await page.getByRole("searchbox", { name: "Werkzeuge filtern" }).fill("rezept");
    await expect(last).toBeHidden();
    await expect(list.getByRole("button", { name: "Kochbuch öffnen", exact: true })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
  });
}

test("a deleted entry comes back, a reload keeps the studio open", async ({ member: page }) => {
  await page.goto("/tools?studio=prompts");
  const app = page.locator(".alo-studio");
  await app.getByLabel("Titel", { exact: true }).fill("Einfach erklären");
  await app.getByLabel("Prompt", { exact: true }).fill("In drei Sätzen.");
  await app.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(app.getByRole("heading", { name: "Einfach erklären" })).toBeVisible();
  await app.getByRole("button", { name: "Löschen", exact: true }).click();
  await expect(app.getByRole("heading", { name: "Einfach erklären" })).toBeHidden();
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(app.getByRole("heading", { name: "Einfach erklären" })).toBeVisible();
  await page.reload();
  await expect(app.getByRole("heading", { name: "Einfach erklären" })).toBeVisible();
  await app.getByRole("button", { name: "Bearbeiten", exact: true }).click();
  const title = app.getByRole("textbox", { name: "Titel", exact: true });
  await expect(title).toBeFocused();
  await expect(title).toHaveValue("Einfach erklären");
});
