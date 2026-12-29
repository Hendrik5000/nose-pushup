import { test, expect } from "./fixtures";
test.describe.configure({ mode: "default", timeout: 120_000 });
test("private diary saves only to this account and closes a paused recap", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/tools");
  const open = page.getByText("Reisetagebuch", { exact: true });
  await open.click({ timeout: 60000 });
  await page.getByLabel("Ort", { exact: true }).fill("Kiel");
  await page.getByLabel("Erinnerung", { exact: true }).fill("Am Hafen");
  await page.getByRole("button", { name: "Erinnerung speichern" }).click();
  await expect(page.getByText("Erinnerung gespeichert.")).toBeVisible();
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((key) => key.startsWith("alo-trip:v2:"));
    if (!key) throw Error("Kein Tagebuch gefunden");
    const other = key.slice(0, key.lastIndexOf(":") + 1) + "00000000-0000-4000-8000-000000000002";
    localStorage.setItem(
      other,
      JSON.stringify([
        { id: "other", place: "Nur Konto B", date: "2026-03-01", text: "Anderes Konto", photo: "" },
      ]),
    );
  });
  await page.reload();
  await open.click();
  await expect(page.getByText("Nur Konto B")).toHaveCount(0);
  await page.getByRole("button", { name: "Mein Reisejahr ansehen" }).click();
  await expect(page.getByRole("region", { name: "Mein Reisejahr" })).toContainText("Am Hafen");
  await page.getByRole("button", { name: "Beenden", exact: true }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Löschen", exact: true }).first().click();
  await expect(page.getByText("Am Hafen")).toHaveCount(0);
  await page.getByLabel("Ort", { exact: true }).fill("Oslo");
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find(
      (key) => key.startsWith("alo-trip:v2:") && key.endsWith("0001"),
    )!;
    localStorage.setItem(
      key,
      JSON.stringify([
        { id: "new", place: "Anderer Tab", date: "2026-03-02", text: "", photo: "" },
      ]),
    );
  });
  await page.getByRole("button", { name: "Erinnerung speichern" }).click();
  await expect(page.getByText(/Anderer Tab hat Änderungen/)).toBeVisible();
  await page.getByRole("button", { name: "Neu laden", exact: true }).click();
  await expect(page.getByText("Anderer Tab", { exact: true })).toBeVisible();
});
test("keyboard shortcut opens Mira over the app and restores focus", async ({ member: page }) => {
  await page.goto("/areas");
  const link = page.getByRole("link", { name: "App-Bibliothek", exact: true }).first();
  await link.press("Shift+F10", { timeout: 60000 });
  const panel = page.getByRole("dialog", { name: "Schnellaktionen" });
  await panel.getByRole("button", { name: "Mira in Nexus öffnen" }).click();
  await expect(page.getByRole("dialog", { name: "Mira", exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/areas$/);
  await page.keyboard.press("Escape");
  await expect(link).toBeFocused();
});
test("personal block app previews its timer and survives reload", async ({ member: page }) => {
  await page.goto("/marketplace");
  const open = page.getByText("Meine Mini-Apps gestalten", { exact: true });
  await open.click({ timeout: 60000 });
  await page.getByRole("button", { name: "Neue Mini-App", exact: true }).click();
  await page.getByRole("textbox", { name: "App-Name", exact: true }).fill("Teepause");
  await expect(
    page.getByRole("region", { name: "Live-Vorschau" }).getByRole("timer"),
  ).toBeVisible();
  await page.getByRole("button", { name: "App speichern", exact: true }).click();
  await page.reload();
  await open.click();
  await page.getByRole("button", { name: "Teepause", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "App-Inhalt: Teepause" }).getByRole("timer"),
  ).toBeVisible();
});
