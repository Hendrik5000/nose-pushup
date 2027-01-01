import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const shots = process.env.ALO_SHOTS;

for (const [width, look] of [
  [320, "dark"],
  [390, "light"],
  [1280, "dark"],
] as const)
  test(`the search helps before and after typing (${width} ${look})`, async ({ member: page }) => {
    (await fillAccount(page)).postfach_items = [];
    await page.emulateMedia({ colorScheme: look });
    await page.setViewportSize({ width, height: 800 });
    await open(page, "/training");
    await expect(async () => {
      await page.keyboard.press("Control+k");
      await expect(page.getByRole("searchbox", { name: "Überall suchen" })).toBeFocused({
        timeout: 1_000,
      });
    }).toPass();
    const input = page.getByRole("searchbox", { name: "Überall suchen" });
    const shot = async (name: string) => {
      await page.waitForTimeout(shots ? 500 : 0);
      if (shots) await page.screenshot({ path: `${shots}/${name}-${width}.png` });
    };
    // A word never continues on the next line.
    const broken = () =>
      page.evaluate(() =>
        [...document.querySelectorAll(".global-search :is(h3, h4, small, button)")]
          .filter((box) => box.checkVisibility() && !box.closest(".sr-only"))
          .flatMap((box) => {
            const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
            const found: string[] = [];
            while (walk.nextNode())
              for (const word of walk.currentNode.textContent!.matchAll(/[^\s-]+/g)) {
                const range = document.createRange();
                range.setStart(walk.currentNode, word.index);
                range.setEnd(walk.currentNode, word.index + word[0].length);
                if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1)
                  found.push(word[0]);
              }
            return found;
          }),
      );
    const overflow = () =>
      page.evaluate(() => {
        const box = document.querySelector(".alo-workspace-content")!;
        return box.scrollWidth - box.clientWidth;
      });

    // Empty: apps to open and examples, the explanation stays folded.
    const tile = page.locator("article").filter({ hasText: "Rangliste" });
    await expect(tile).toBeVisible();
    await expect(page.getByText("Kein KI-Anbieter erhält die Suche")).toBeHidden();
    await shot("empty");
    expect(await problems(page)).toEqual([]);
    expect(await overflow()).toBeLessThanOrEqual(0);
    expect(await broken()).toEqual([]);

    // An example is only written into the field, nothing is done yet.
    await page.getByRole("button", { name: "300 ml Wasser" }).click();
    await expect(input).toHaveValue("300 ml Wasser");
    await expect(input).toBeFocused();
    await expect(page.getByRole("button", { name: "300 ml Wasser eintragen" })).toBeVisible();
    await page.getByRole("button", { name: "Eingabe leeren" }).click();
    await expect(input).toHaveValue("");

    // Typing: hits at once, the personal search on a tap.
    await input.fill("Training");
    await expect(page.getByRole("heading", { name: "In Alo" })).toBeVisible();
    await shot("typed");
    expect(await problems(page)).toEqual([]);
    expect(await overflow()).toBeLessThanOrEqual(0);
    expect(await broken()).toEqual([]);
    await page.getByRole("button", { name: /Auch in deinen Inhalten suchen/ }).click();
    await expect(page.getByRole("heading", { name: /\d+ Treffer/ })).toBeVisible();
    await shot("found");
    expect(await problems(page)).toEqual([]);
    expect(await overflow()).toBeLessThanOrEqual(0);
    expect(await broken()).toEqual([]);

    // Pinned and searched things greet the next visit; a whole tile opens its app.
    await page
      .getByRole("button", { name: /^Mehr zu / })
      .first()
      .click();
    await shot("more");
    expect(await problems(page)).toEqual([]);
    await page.getByRole("button", { name: /als Suchfavorit anheften/ }).click();
    await page.getByRole("button", { name: "Eingabe leeren" }).click();
    await expect(page.getByRole("heading", { name: "Angeheftet" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Nach Training suchen" })).toBeVisible();
    await shot("again");
    expect(await problems(page)).toEqual([]);
    await tile.click({ position: { x: 20, y: 20 } });
    await expect(page).toHaveURL(/\/leaderboard/);
  });
