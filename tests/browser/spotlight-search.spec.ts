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
