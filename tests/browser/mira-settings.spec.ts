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
    await expect(row("Miras Stimme").locator("summary")).toContainText("Anna, Tempo normal");
    if (process.env.ALO_SHOTS)
      await page.screenshot({
        path: `${process.env.ALO_SHOTS}/settings-${width}.png`,
        fullPage: true,
      });

    for (const name of ROWS) {
      await row(name).first().locator("summary").first().click();
      await expect(row(name).first().locator(".settings-fold-body")).toBeVisible();
      expect(await problems(page), name).toEqual([]);
    }
    if (process.env.ALO_SHOTS)
      await page.screenshot({
        path: `${process.env.ALO_SHOTS}/settings-open-${width}.png`,
        fullPage: true,
      });
    // The row follows what is chosen under it.
    await row("Miras Stimme").getByRole("radio", { name: "Zügig" }).check();
    await expect(row("Miras Stimme").locator("summary")).toContainText("Tempo zügig");
  });

test("the same settings open in Mira's chat, at the access when that is what is missing", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/ai");
  await page.getByRole("button", { name: /KI-Zugang einrichten/ }).click();
  const settings = page.locator(".mira-settings");
  await expect(settings.getByRole("heading", { level: 2 })).toHaveCount(4);
  await expect(settings).toContainText("Mira braucht noch einen Zugang zur KI");
  if (process.env.ALO_SHOTS)
    await page.screenshot({ path: `${process.env.ALO_SHOTS}/settings-chat.png` });
  expect(await problems(page)).toEqual([]);
});
