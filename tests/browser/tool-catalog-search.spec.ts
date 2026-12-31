import { expect, test } from "./fixtures";
import { fillAccount } from "./filled-account";

test("global search opens an existing tool in place and a studio by its real route", async ({
  member: page,
}) => {
  (await fillAccount(page)).postfach_items = [];
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto("/health");
  const launcher = page.locator('.tool-shelf [data-tool="body"]:visible').first();
  await expect(launcher).toBeVisible();
  await launcher.focus();
  await page.keyboard.press("Control+k");
  const input = page.getByRole("searchbox", { name: "Überall suchen" });
  await input.fill("Maximalkraft");
  const strength = page.locator("article").filter({
    has: page.getByRole("heading", { name: "Maximalkraft", exact: true }),
  });
  await strength.getByRole("button", { name: "Werkzeug öffnen" }).click();
  await expect(page.getByRole("dialog", { name: "Maximalkraft" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/health");
  await page.keyboard.press("Escape");
  await expect(launcher).toBeFocused();
  await page.keyboard.press("Control+k");
  await input.fill("PDF-Studio");
  const pdf = page.locator("article").filter({
    has: page.getByRole("heading", { name: "PDF-Studio", exact: true }),
  });
  await pdf.getByRole("link", { name: "Werkzeug öffnen" }).click();
  await expect(page).toHaveURL(/\/tools\?studio=pdf/);
  await expect(
    page.getByRole("heading", { name: "PDF-Studio", exact: true, level: 1 }),
  ).toBeVisible();
});
