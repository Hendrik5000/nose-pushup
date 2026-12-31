import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

test.beforeEach(async ({ member: page }) => {
  await fillAccount(page).then((tables) => {
    tables.postfach_items = [];
  });
});

test("the menu colours share one line and every look stays selectable", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/settings/appearance");
  await expect(page.locator("button.settings-fold")).toHaveCount(4);
  const show = async (name: string) => {
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
    await expect(page.getByRole("dialog", { name })).toBeVisible();
  };
  await show("Menüfarbe");
  const colours = page.getByRole("group", { name: "Menü-Akzentfarbe wählen" }).getByRole("button");
  await expect(colours).toHaveCount(5);
  const tops = await colours.evaluateAll((all) =>
    all.map((one) => Math.round(one.getBoundingClientRect().top)),
  );
  expect(new Set(tops).size).toBe(1);
  await colours.nth(1).click();
  await expect(colours.nth(1)).toHaveAttribute("aria-pressed", "true");

  await show("Designstil");
  await expect(
    page.getByRole("group", { name: "Designstil auswählen" }).getByRole("button"),
  ).toHaveCount(6);
  await show("Homebar & Navigation");
  await expect(
    page.getByRole("group", { name: "Homebar auswählen" }).getByRole("button"),
  ).toHaveCount(4);

  await show("Farbwelt");
  const palettes = page.getByRole("group", { name: "Design auswählen" });
  await expect(palettes.locator(".studio-palette")).toHaveCount(14);

  // The favourites filter appears with the first favourite.
  await expect(page.getByRole("button", { name: /Nur Favoriten/ })).toHaveCount(0);
  await palettes
    .getByRole("button", { name: /^Favorit: / })
    .first()
    .click();
  await page.getByRole("button", { name: "Nur Favoriten (1)" }).click();
  await expect(palettes.locator(".studio-palette")).toHaveCount(1);

  await page.getByText("Komplette Looks").click();
  await page.getByRole("button", { name: /Klassischer Gesamtlook/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "solar");
});

test("calisthenics starts with today's exercise; the check-in opens in place", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/calisthenics");
  const main = page.locator("main.classic-only");
  const train = main.getByRole("link", { name: /trainieren/ });
  const row = main.getByText("Check-in & Belastung");
  await expect(train).toBeInViewport();
  expect((await train.boundingBox())!.y).toBeLessThan((await row.boundingBox())!.y);
  await expect(main.getByText("Heute noch nicht eingecheckt")).toBeVisible();
  await expect(main.getByText("Energielevel")).toBeHidden();
  await row.click();
  await main.getByRole("button", { name: /^Energie 4/ }).click();
  await main.getByRole("button", { name: /^Gelenke \/ Schmerz 1/ }).click();
  await main.getByRole("button", { name: "Check-in speichern" }).click();
  await expect(main.getByText("Tages-Check-in erledigt")).toBeVisible();
  await expect(main.getByText("Heute noch nicht eingecheckt")).toHaveCount(0);
});

test("the rankings mark the first three places once", async ({ member: page }) => {
  for (const path of ["/battle-league", "/leaderboard"]) {
    await open(page, path);
    await expect(page.locator("li[data-place]")).toHaveCount(3);
    await expect(page.getByText("Podium")).toHaveCount(0);
  }
  await open(page, "/battle-league");
  await page.getByText("Deine Rivalen").click();
  await expect(page.getByRole("link", { name: /^Revanche gegen / }).first()).toBeVisible();
});
