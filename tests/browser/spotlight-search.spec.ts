import { expect, test } from "./fixtures";
import { fillAccount } from "./filled-account";

test("Spotlight calculates, converts and hands a quick tool off after closing", async ({
  member: page,
}) => {
  (await fillAccount(page)).postfach_items = [];
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto("/health");
  const launcher = page.locator('.tool-shelf [data-tool="body"]:visible').first();
  await expect(launcher).toBeVisible();
  await launcher.focus();
  await page.keyboard.press("Control+k");
  const input = page.getByRole("searchbox", { name: "Überall suchen" });
  const result = page.getByRole("region", { name: "Sofortergebnis" });
  const direct = page.getByRole("region", { name: "Direkt erledigen" });

  await input.fill("2 + 3 × 4");
  await expect(result.getByText("= 14", { exact: true })).toBeVisible();
  await expect(result.getByText("Auf diesem Gerät")).toBeVisible();
  await expect(input).toBeFocused();
  await result.getByRole("button", { name: "Ergebnis kopieren" }).click();
  await expect(result.getByRole("status")).toHaveText("Ergebnis kopiert.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("14");

  await input.fill("90 min in h");
  await expect(result.getByText("= 1,5 h", { exact: true })).toBeVisible();
  await input.fill("1 kg in km");
  await expect(result).toHaveCount(0);
  await input.fill("1 / 0");
  await expect(result).toHaveCount(0);

  await input.fill("metronom 112");
  await direct.getByRole("button", { name: "Metronom mit 112 Schlägen öffnen" }).click();
  const tool = page.getByRole("dialog", { name: "Metronom" });
  await expect(tool.getByLabel("Tempo")).toHaveValue("112");
  await expect(tool.getByRole("button", { name: "Start" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/health");
  await page.keyboard.press("Escape");
  await expect(launcher).toBeFocused();
});

test("The app library immediately calculates and sends the current query to Spotlight", async ({
  member: page,
}) => {
  (await fillAccount(page)).postfach_items = [];
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto("/areas");
  const apps = page.getByRole("searchbox", { name: "Apps suchen" });
  await apps.fill("1+1=");
  await expect(
    page.getByRole("region", { name: "Sofortergebnis" }).getByText("= 2", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Keine passende App gefunden.")).toHaveCount(0);
  await apps.press("Enter");
  const global = page.getByRole("searchbox", { name: "Überall suchen" });
  await expect(global).toHaveValue("1+1=");
  await expect(
    page
      .getByRole("dialog")
      .getByRole("region", { name: "Sofortergebnis" })
      .getByText("= 2", { exact: true }),
  ).toBeVisible();
  await global.press("Escape");
  await expect(apps).toBeFocused();
  await page.evaluate(() => {
    for (const userId of ["other-account", "00000000-0000-4000-8000-000000000001"]) {
      window.dispatchEvent(
        new CustomEvent("alo-open-spotlight", {
          detail: { userId, epoch: -1, query: "private stale query" },
        }),
      );
    }
  });
  await expect(global).toHaveCount(0);
  await page.keyboard.press("Control+k");
  await expect(global).toHaveValue("");
  await global.press("Escape");
  await expect(apps).toBeFocused();
  await apps.fill("metronom 112");
  await page.getByRole("button", { name: "Überall suchen", exact: true }).click();
  await expect(global).toHaveValue("metronom 112");
  await expect(
    page.getByRole("button", { name: "Metronom mit 112 Schlägen öffnen" }),
  ).toBeVisible();
  await global.press("Escape");
  await apps.fill("90 min in h");
  await expect(
    page.getByRole("region", { name: "Sofortergebnis" }).getByText("= 1,5 h", { exact: true }),
  ).toBeVisible();
  await apps.fill("1 kg in km");
  await expect(page.getByRole("region", { name: "Sofortergebnis" })).toHaveCount(0);
  await page.getByRole("button", { name: "Mit dieser Eingabe überall suchen" }).click();
  await expect(global).toHaveValue("1 kg in km");
  await expect(
    page.getByRole("dialog").getByRole("region", { name: "Sofortergebnis" }),
  ).toHaveCount(0);
  await expect(page.getByText("Noch kein passender Treffer.")).toHaveCount(0);
});
