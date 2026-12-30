import { expect } from "@playwright/test";
import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { test } from "./fixtures";

test("an empty inbox is one short row for each part", async ({ member: page }) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  await open(page, "/postfach");
  for (const id of ["postfach-open", "postfach-reminders", "postfach-history"]) {
    const part = page.locator(`section[aria-labelledby="${id}"]`);
    await expect(part).toHaveAttribute("data-postfach-empty", "true");
    expect((await part.boundingBox())!.height).toBeLessThan(90);
  }
  const settings = page.getByRole("link", { name: "Benachrichtigungseinstellungen öffnen" });
  expect((await settings.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(page.getByRole("button", { name: "Aktualisieren", exact: true })).toBeVisible();
});

test("a message in the inbox is a row, not a card inside a card", async ({ member: page }) => {
  await fillAccount(page);
  await open(page, "/postfach");
  const later = page.getByRole("button", { name: "Später im Postfach ansehen" });
  await later.click();
  const message = page.locator("section[aria-labelledby=postfach-history] article").last();
  await expect(message).toBeVisible();
  expect(
    await message.evaluate((element) => {
      const { borderLeftWidth, boxShadow, backgroundColor } = getComputedStyle(element);
      return { borderLeftWidth, boxShadow, backgroundColor };
    }),
  ).toEqual({ borderLeftWidth: "0px", boxShadow: "none", backgroundColor: "rgba(0, 0, 0, 0)" });
});

for (const width of [320, 390])
  test(`the marketplace collections share one line at ${width} px`, async ({ member: page }) => {
    await page.setViewportSize({ width, height: 844 });
    await fillAccount(page);
    await open(page, "/marketplace");
    const names = page.getByRole("navigation", { name: "Marketplace-Kategorien" });
    await expect(names.getByRole("button")).toHaveCount(4);
    // The widest font a device may fall back to; the build server draws with it as well.
    await page.addStyleTag({ content: '* { font-family: "DejaVu Sans" !important; }' });
    const tops = await names
      .getByRole("button")
      .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().top));
    expect(new Set(tops).size).toBe(1);
  });

test("a running program puts today's workout first and offers no dead start buttons", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  await open(page, "/programs");
  const main = page.locator("main:visible");
  const start = main.getByRole("button", { name: "Session starten" });
  const done = main.getByRole("button", { name: "Tag erledigt" });
  expect((await start.boundingBox())!.y).toBeLessThan((await done.boundingBox())!.y);
  await expect(main.getByText(/Beende zuerst dein laufendes Programm/)).toBeVisible();
  await expect(main.getByRole("button", { name: "Starten", exact: true })).toHaveCount(0);
});
