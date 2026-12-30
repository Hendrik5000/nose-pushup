import type { Page } from "@playwright/test";
import { resultCode } from "../../src/lib/arcade";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};
const at = (page: Page, day: string) => page.clock.setFixedTime(new Date(`${day}T12:00:00`));

for (const scheme of ["light", "dark"] as const) {
  test(`the duel is played once and compared with a friend, ${scheme}`, async ({
    member: page,
  }) => {
    (await fillAccount(page)).postfach_items = [];
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 320, height: 760 });
    await open(page, "/tools?tool=duel");
    const tool = page.getByRole("dialog", { name: "Tagesduell" });
    const friend = resultCode({
      kind: "duel",
      day: await page.evaluate(() => new Date().toLocaleDateString("sv")),
      scores: [80, 60, 40, 20],
      who: "Mia",
    });
    await tool.getByLabel("Nachricht von einem Freund einfügen").fill(`Schlag das: ${friend}`);
    await tool.getByRole("button", { name: "Übernehmen" }).click();
    await expect(tool.getByText(/Mia hat schon gespielt/)).toBeVisible();
    await expect(tool.getByText("200")).toHaveCount(0);
    expect(await problems(page)).toEqual([]);
    await shot(page, `duel-start-${scheme}`);

    await tool.getByRole("button", { name: "Duell beginnen" }).click();
    const questions = async () => {
      for (let turn = 0; turn < 5; turn++) {
        await tool.locator(".arcade-answers button").first().click();
        await expect(tool.locator("[data-right]")).toHaveCount(1);
        if (turn === 0) expect(await problems(page)).toEqual([]);
        if (turn === 0) await shot(page, `duel-question-${scheme}`);
        await tool.getByRole("button", { name: /Weiter|Ergebnis zeigen/ }).click();
      }
    };
    await questions();
    const pad = tool.locator(".arcade-pad");
    for (let round = 0; round < 3; round++) {
      await expect(pad).toHaveAttribute("data-state", "go");
      await pad.click();
      await expect(pad).toHaveAttribute("data-state", "shown");
      await pad.click();
    }
    await questions();
    for (let round = 0; round < 3; round++) {
      await tool.getByRole("button", { name: "Stopp" }).click();
      if (round === 0) await shot(page, `duel-timing-${scheme}`);
      await tool.getByRole("button", { name: /Weiter|Ergebnis zeigen/ }).click();
    }
    await expect(tool.getByText("von 400 Punkten")).toBeVisible();
    await expect(tool.getByRole("button", { name: "Duell beginnen" })).toHaveCount(0);
    await expect(tool.locator(".standings")).toContainText("Mia");
    await expect(tool.getByRole("button", { name: /Ergebnis an Freunde/ })).toBeVisible();
    expect(await problems(page)).toEqual([]);
    await shot(page, `duel-end-${scheme}`);
  });

  test(`the island shows what was done, ${scheme}`, async ({ member: page }) => {
    (await fillAccount(page)).postfach_items = [];
    await page.emulateMedia({ colorScheme: scheme });
    await open(page, "/tools?tool=world");
    const tool = page.getByRole("dialog", { name: "Deine Welt" });
    await expect(tool.getByRole("img")).toHaveAttribute("aria-label", /7 Berge/);
    await shot(page, `world-${scheme}`);
    await tool.getByRole("button", { name: "7 Berge" }).click();
    await expect(tool.getByRole("status")).toContainText(/Training bringt hier etwas Neues/);
    expect(await problems(page)).toEqual([]);
  });
}

// One week shows every game once. Each opens at 320 px, and the counted ones can be won.
const WEEK = ["01", "02", "03", "04", "05", "06", "07"].map((day) => `2026-06-${day}`);
for (const day of WEEK)
  test(`the game of the ${day} fits and starts`, async ({ member: page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await at(page, day);
    await page.goto("/tools?tool=arcade");
    const tool = page.getByRole("dialog", { name: "Spiel des Tages" });
    await tool.getByRole("button", { name: "Spielen" }).click();
    const game = tool.locator(".arcade");
    await expect(game).toBeVisible();
    expect(await problems(page)).toEqual([]);
    const name = await game.getAttribute("data-game");
    await shot(page, `arcade-${name}`);
    if (name === "odd") {
      await game.locator("[data-odd]").click();
      await expect(game.getByText("1 gefunden")).toBeVisible();
    }
    if (name === "sums") {
      const task = (await game.locator(".arcade-sum > span").textContent())!;
      const [a, sign, b] = task.split(" ");
      const result = sign === "+" ? +a + +b : sign === "×" ? +a * +b : +a - +b;
      await game.getByRole("textbox").fill(String(result));
      await expect(game.getByText("1 richtig")).toBeVisible();
    }
  });
