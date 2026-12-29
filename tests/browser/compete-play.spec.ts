import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

test.beforeEach(async ({ member: page }) => {
  await fillAccount(page).then((tables) => {
    tables.postfach_items = [];
  });
});

const top = (locator: import("@playwright/test").Locator) =>
  locator.evaluate((element) => element.getBoundingClientRect().top);

for (const width of [320, 390])
  test(`an open challenge comes first in the arena at ${width} px`, async ({ member: page }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page, "/battle");
    const accept = page.getByRole("main").getByRole("button", { name: "Annehmen" });
    await expect(accept).toBeVisible();
    const search = page.getByRole("button", { name: "Gegner suchen" });
    const friend = page.getByRole("button", { name: "Jonas zum Battle einladen" });
    expect(await top(accept)).toBeLessThan(await top(search));
    expect(await top(search)).toBeLessThan(await top(friend));
    // Nothing was sent, so there is no empty box saying so.
    await expect(page.getByText(/Gesendete Einladungen/)).toHaveCount(0);

    // The code and its button share one line.
    const code = (await page.getByLabel("Beitritts-Code").boundingBox())!;
    const join = (await page.getByRole("button", { name: "Beitreten" }).boundingBox())!;
    expect(Math.abs(code.y - join.y)).toBeLessThan(4);
    expect(join.height).toBeGreaterThanOrEqual(44);

    // The invitation carries the chosen kind of battle.
    await page.getByRole("button", { name: /^60s Sprint/ }).click();
    await friend.click();
    await expect(page.getByRole("group", { name: "Battle-Einladung bestätigen" })).toContainText(
      "Jonas zum Sprint einladen?",
    );
  });

test("the season shows its ranking without a tap", async ({ member: page }) => {
  await open(page, "/season");
  const ranking = page.locator(".alo-season-ranking li");
  await expect(ranking.first()).toBeVisible();
  await expect(ranking.first()).toHaveAttribute("data-place", "1");
  await expect(page.locator('.alo-season-ranking [data-self="true"]')).toHaveCount(1);
  await expect(page.getByText("Belohnungs-Shop", { exact: false })).toBeVisible();
});

test("games start with the games and one row of filters", async ({ member: page }) => {
  await open(page, "/games");
  const library = page.getByRole("heading", { name: "Alo-Spiele" });
  const hub = page.getByRole("link", { name: /GTA VI Hub/ });
  await expect(hub).toBeVisible();
  expect(await top(library)).toBeLessThan(await top(hub));

  const list = page.locator('section[aria-labelledby="alo-games-library-title"] > ul > li');
  const all = await list.count();
  const steering = page.getByLabel("Steuerung filtern");
  const choices = await steering
    .locator("option")
    .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
  expect(choices[0]).toBe("all");
  const counts: number[] = [];
  for (const choice of choices.slice(1)) {
    await steering.selectOption(choice);
    await expect(page.getByRole("status").filter({ hasText: /Spiele?/ })).toBeVisible();
    counts.push(await list.count());
  }
  expect(Math.min(...counts)).toBeLessThan(all);
  await steering.selectOption("all");
  await expect(list).toHaveCount(all);
});

test("a club opens with its members and posts, rarely used parts stay folded", async ({
  member: page,
}) => {
  await open(page, "/clubs");
  const part = (title: string) =>
    page.locator("details.alo-club-fold").filter({ has: page.getByText(title, { exact: true }) });
  await expect(part("Mitglieder diese Woche").locator("li").first()).toBeVisible();
  await expect(part("Mitglieder diese Woche").locator("li").first()).toHaveAttribute(
    "data-place",
    "1",
  );
  await expect(part("Club-Feed").getByLabel("Nachricht")).toBeVisible();
  await expect(part("Mitgliedschaft")).not.toHaveAttribute("open");
  // What was folded by hand stays folded while the page goes on working.
  await part("Mitglieder diese Woche").locator("summary").click();
  await part("Club-Feed").getByLabel("Nachricht").fill("Guten Morgen");
  await expect(part("Mitglieder diese Woche")).not.toHaveAttribute("open");
});
