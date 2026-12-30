import { fillAccount } from "./filled-account";
import { open, problems } from "./checks";
import { expect, test } from "./fixtures";

const shot = (name: string) =>
  process.env.ALO_SHOTS ? { path: `${process.env.ALO_SHOTS}/${name}.png` } : null;

test("a sentence becomes a meal, can be changed and comes back after deleting", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tools?tool=food");
  const tool = page.getByRole("dialog", { name: "Essen" });
  await tool.getByRole("button", { name: "Frühstück" }).click();
  await tool.getByLabel("Was gab es?").fill("2 Brötchen mit Käse und 200 g Quark, Zauberkuchen");
  await expect(tool.getByRole("list", { name: "Erkannt" }).getByRole("listitem")).toHaveCount(3);
  await tool.getByRole("button", { name: "3 eintragen" }).click();
  // What it does not know is said and stays where it was written.
  await expect(tool.getByLabel("Was gab es?")).toHaveValue("Zauberkuchen");
  const breakfast = tool.locator(".food-meal");
  await expect(breakfast.getByRole("listitem")).toHaveCount(3);
  await expect(breakfast).toContainText("200 g, 134 kcal");
  await breakfast.getByRole("button", { name: /^Mehr .*quark/i }).click();
  await expect(breakfast).toContainText("250 g");
  await breakfast.getByRole("button", { name: /quark löschen/i }).click();
  await expect(breakfast.getByRole("listitem")).toHaveCount(2);
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(breakfast.getByRole("listitem")).toHaveCount(3);

  await tool.getByRole("button", { name: "Eigene Werte eingeben" }).click();
  await tool.locator(".tool-form").getByRole("button", { name: "Eintragen" }).click();
  await expect(breakfast.getByRole("listitem")).toHaveCount(4);
  expect(await problems(page)).toEqual([]);
  const picture = shot("food");
  if (picture) await page.screenshot(picture);
  await page.reload();
  await expect(breakfast.getByRole("listitem")).toHaveCount(4);
});

test("a race goes on after a reload and ends with a time", async ({ member: page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tools?tool=race");
  const tool = page.getByRole("dialog", { name: "Lauf und Kraft" });
  await tool.getByRole("button", { name: "Starten" }).click();
  const next = tool.getByRole("button", { name: "Geschafft, weiter" });
  await next.click();
  await expect(tool).toContainText("Abschnitt 2 von 16");
  expect(await problems(page)).toEqual([]);
  const picture = shot("race");
  if (picture) await page.screenshot(picture);
  await page.reload();
  await expect(tool).toContainText("Abschnitt 2 von 16");
  await tool.getByRole("button", { name: "Letzten Tipp zurücknehmen" }).click();
  await expect(tool).toContainText("Abschnitt 1 von 16");
  for (let part = 1; part < 16; part++) {
    await expect(tool).toContainText(`Abschnitt ${part} von 16`);
    await next.click();
  }
  await tool.getByRole("button", { name: "Im Ziel" }).click();
  await expect(tool.getByRole("heading", { name: "Deine Zeiten" })).toBeVisible();
  await expect(tool.getByText(/, Bestzeit$/)).toBeVisible();
  await page.reload();
  await expect(tool.getByText(/, Bestzeit$/)).toBeVisible();
});

test("the strongest set names a rank and what to do next time", async ({ member: page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tools?tool=max");
  const tool = page.getByRole("dialog", { name: "Maximalkraft" });
  await tool.getByLabel("Übung").fill("Bankdrücken");
  await tool.getByRole("button", { name: "Mit deinem Körpergewicht vergleichen" }).click();
  await expect(tool.getByRole("region", { name: "Dein Kraft-Rang" })).toBeVisible();
  await tool.getByRole("button", { name: "Satz merken" }).click();
  await expect(tool.locator(".tool-next")).toBeVisible();
  expect(await problems(page)).toEqual([]);
  const picture = shot("rank");
  if (picture) await page.screenshot(picture);
});

for (const [width, scheme] of [
  [320, "dark"],
  [390, "light"],
  [1280, "dark"],
] as const)
  test(`pets show their mood, join with the trainings and can be chosen (${width}px, ${scheme})`, async ({
    member: page,
  }) => {
    await fillAccount(page).then((tables) => {
      // The reminder about new messages would lie over the page.
      tables.postfach_items = [];
    });
    await page.setViewportSize({ width, height: 844 });
    await page.addInitScript((mode) => localStorage.setItem("alo-theme-mode", mode), scheme);
    await open(page, "/settings/apps/mira");
    await page.locator(".settings-fold").filter({ hasText: "Alo Pets" }).locator("summary").click();
    const card = page.locator(".pet-card");
    await expect(card.locator(".pet-way")).toBeVisible();
    // 96 trainings: everyone but the last one is there, and how many are missing is said.
    await expect(page.getByRole("button", { name: /^Luna/ })).toBeEnabled();
    await expect(page.getByRole("button", { name: /^Drako/ })).toBeDisabled();
    await expect(page.getByText("Noch 4 Trainings, dann kommt Drako dazu.")).toBeVisible();
    await page.getByRole("button", { name: "Mochi", exact: true }).click();
    await expect(card).toHaveAttribute("data-mascot", "mochi");
    await card.getByRole("button", { name: "Mochi streicheln" }).click();
    await expect(card.locator(".pet-hearts")).toHaveCount(1);
    await expect(card.locator(".pet-hearts")).toHaveCount(0);
    expect(await problems(page)).toEqual([]);
    const picture = shot(`pets-${width}`);
    if (picture) await page.screenshot({ ...picture, fullPage: true });

    await open(page, "/dashboard");
    await expect(page.locator(".pet-card")).toHaveAttribute("data-mascot", "mochi");
    await page.locator(".pet-card").scrollIntoViewIfNeeded();
    await expect(page.locator(".pet-card .pet-way")).toBeVisible();
    expect(await problems(page)).toEqual([]);
    const home = shot(`pet-home-${width}`);
    if (home) await page.screenshot(home);

    await open(page, "/health");
    const week = page.getByRole("region", { name: "Deine Woche" });
    await expect(week.getByRole("listitem")).toHaveCount(5);
    await week.scrollIntoViewIfNeeded();
    expect(await problems(page)).toEqual([]);
    const bloom = shot(`bloom-${width}`);
    if (bloom) await page.screenshot(bloom);
  });
