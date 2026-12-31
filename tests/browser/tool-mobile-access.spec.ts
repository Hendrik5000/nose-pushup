import { expect, test } from "./fixtures";
import { fillAccount } from "./filled-account";

test("the 390px library exposes a visible search entry without a keyboard shortcut", async ({
  member: page,
}) => {
  (await fillAccount(page)).postfach_items = [];
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto("/health");
  await page.getByRole("link", { name: "App-Bibliothek", exact: true }).click();
  await expect(page).toHaveURL(/\/areas$/);
  const launcher = page.getByRole("button", { name: "Überall suchen", exact: true });
  await expect(launcher).toBeVisible();
  await launcher.click();
  const search = page.getByRole("searchbox", { name: "Überall suchen" });
  await search.fill("Maximalkraft");
  const strength = page.locator("article").filter({
    has: page.getByRole("heading", { name: "Maximalkraft", exact: true }),
  });
  await strength.getByRole("button", { name: "Werkzeug öffnen" }).click();
  const dialog = page.getByRole("dialog", { name: "Maximalkraft" });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\/areas$/);
  await dialog.getByRole("button", { name: "Schließen" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(launcher).toBeVisible();
  await expect(launcher).toBeFocused();
  await launcher.click();
  await search.fill("PDF-Studio");
  const pdf = page.locator("article").filter({
    has: page.getByRole("heading", { name: "PDF-Studio", exact: true }),
  });
  await pdf.getByRole("link", { name: "Werkzeug öffnen" }).click();
  await expect(page).toHaveURL(/\/tools\?studio=pdf/);
  await expect(
    page.getByRole("heading", { name: "PDF-Studio", exact: true, level: 1 }),
  ).toBeVisible();
});
