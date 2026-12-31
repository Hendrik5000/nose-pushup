import { expect, test } from "./fixtures";
import { open } from "./checks";

for (const width of [320, 1280]) {
  test(`Settings search finds real app settings directly (${width}px)`, async ({
    member: page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, "/profile");
    const search = page.getByRole("searchbox", { name: "Einstellungsbereiche durchsuchen" });
    const results = page.getByRole("region", { name: "Passende App-Einstellungen" });
    await expect(results).toHaveCount(0);
    await search.fill("Gemini API-Schlüssel");
    await expect(results.getByRole("link")).toHaveCount(1);
    await expect(results.getByRole("link", { name: "Mira-Einstellungen öffnen" })).toBeVisible();
    await search.fill("Smartwatch");
    await expect(results.getByRole("link")).toHaveCount(1);
    await expect(
      results.getByRole("link", { name: "Alo Health-Einstellungen öffnen" }),
    ).toBeVisible();
    await search.fill("kein Treffer");
    await expect(results).toHaveCount(0);
    await page.getByRole("button", { name: "Suche zurücksetzen" }).click();
    await expect(search).toHaveValue("");
    await expect(search).toBeFocused();
    await search.fill("OpenRouter Modell");
    await results.getByRole("link", { name: "Mira-Einstellungen öffnen" }).press("Enter");
    await expect(page).toHaveURL(/\/settings\/apps\/mira/);
    await expect(page.locator("main[data-preferences='mira']")).toBeVisible();
  });
}
