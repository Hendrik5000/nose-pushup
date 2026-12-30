import { expect, test } from "./fixtures";
for (const width of [320, 390, 1280]) {
  test("Mira activities prepare drafts at " + width + "px", async ({ member: page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/ai");
    const plus = page.getByLabel("Anhänge und Werkzeuge öffnen");
    await plus.click();
    await page.getByRole("button", { name: "Mira Mysteries" }).click();
    const dialog = page.getByRole("dialog", { name: "Mira Mysteries" });
    for (let i = 1; i <= 3; i++) await dialog.getByText("Spur " + i + " untersuchen").click();
    await dialog.getByText("Nach allen Spuren beschuldigen").click();
    await expect(dialog.getByText(/Fall gelöst/)).toBeVisible();
    await page.keyboard.press("Escape");
    await plus.click();
    await page.getByRole("button", { name: "Mira Debate" }).click();
    await page.getByLabel("Streitfrage").fill("Bahn oder Rad?");
    await page.getByText("Debatte im Chat vorbereiten").click();
    await expect(page.locator("textarea:visible").first()).toHaveValue(
      /Debatte zu .*Bahn oder Rad/,
    );
  });
}
