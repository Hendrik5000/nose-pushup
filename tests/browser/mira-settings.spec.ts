import { fillAccount } from "./filled-account";
import { open, problems } from "./checks";
import { expect, test } from "./fixtures";
import { giveVoices } from "./voices";

const ROWS = [
  "Antwortstil",
  "Miras Stimme",
  "Alo Pets",
  "KI-Anbieter",
  "Agent",
  "Alo Code",
  "Mira-Gedächtnis",
  "Datenfreigaben",
  "Daten, die beim Senden mitgehen",
  "Spracheingabe",
  "Nutzung und Aktivität",
];

for (const [width, height, scheme] of [
  [320, 568, "dark"],
  [390, 844, "light"],
  [1280, 800, "dark"],
] as const)
  test(`Mira's settings stand in four groups and say what is set (${width}px, ${scheme})`, async ({
    member: page,
  }) => {
    await fillAccount(page).then((tables) => {
      tables.postfach_items = [];
    });
    await giveVoices(page, [{ name: "Anna (Premium)" }]);
    await page.setViewportSize({ width, height });
    await page.addInitScript((mode) => localStorage.setItem("alo-theme-mode", mode), scheme);
    await open(page, "/settings/apps/mira");
    const settings = page.locator(".mira-settings");
    await expect(settings.getByRole("heading", { level: 2 })).toHaveText([
      "So ist Mira",
      "Zugang zur KI",
      "Agent und Alo Code",
      "Deine Daten",
    ]);
    const row = (name: string) =>
      settings.locator(".settings-fold").filter({ has: page.getByText(name, { exact: true }) });
    await expect(row("Miras Stimme")).toContainText("Anna, Tempo normal");
    if (process.env.ALO_SHOTS)
      await page.screenshot({
        path: `${process.env.ALO_SHOTS}/settings-${width}.png`,
        fullPage: true,
      });

    for (const name of ROWS) {
      await row(name).click();
      const window = page.getByRole("dialog", { name });
      await expect(window.locator(".settings-window-body")).toBeVisible();
      expect(await problems(page), name).toEqual([]);
      if (process.env.ALO_SHOTS)
        await page.screenshot({
          path: `${process.env.ALO_SHOTS}/window-${width}-${ROWS.indexOf(name)}.png`,
        });
      await window.getByRole("button", { name: "Schließen", exact: true }).last().click();
      await expect(window).toHaveCount(0);
      await expect(row(name)).toBeFocused();
    }
    // The row follows what is chosen in its window.
    await row("Miras Stimme").click();
    await page.getByRole("radio", { name: "Zügig" }).check();
    await page.keyboard.press("Escape");
    await expect(row("Miras Stimme")).toContainText("Tempo zügig");
  });

test("going back closes the window and stays on the page; no row carries a plus", async ({
  member: page,
}) => {
  await page.addInitScript(() => localStorage.setItem("np-design-style", "performance"));
  await open(page, "/settings/apps");
  await page.locator('main a[href^="/settings/apps/mira"]').click();
  await expect(page.locator("html")).toHaveAttribute("data-design-style", "performance");
  const row = page.locator(".settings-fold", { hasText: "Antwortstil" });
  expect(await row.evaluate((one) => getComputedStyle(one, "::before").content)).toBe("none");
  await row.click();
  const window = page.getByRole("dialog", { name: "Antwortstil" });
  await expect(window).toBeVisible();
  await page.evaluate(() => history.back());
  await expect(window).toHaveCount(0);
  await expect(page).toHaveURL(/apps\/mira/);
  await page.goBack();
  await expect(page).toHaveURL(/\/settings\/apps$/);
});

test("a missing access leads from one window straight to the other", async ({ member: page }) => {
  await open(page, "/settings/apps/mira");
  for (const from of ["Agent", "Alo Code"]) {
    await page
      .locator(".settings-fold")
      .filter({ has: page.getByText(from, { exact: true }) })
      .click();
    await page.getByRole("link", { name: "KI-Zugang einrichten" }).click();
    await expect(page.getByRole("dialog", { name: "KI-Anbieter" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});

test("the same settings open in Mira's chat, at the access when that is what is missing", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/ai");
  await page.getByRole("button", { name: /KI-Zugang einrichten/ }).click();
  const settings = page.locator(".mira-settings");
  await expect(settings.locator("section > h2")).toHaveCount(4);
  await expect(settings).toContainText("Mira braucht noch einen Zugang zur KI");
  await expect(page.getByRole("dialog", { name: "KI-Anbieter" })).toBeVisible();
  if (process.env.ALO_SHOTS)
    await page.screenshot({ path: `${process.env.ALO_SHOTS}/settings-chat.png` });
  expect(await problems(page)).toEqual([]);
});
