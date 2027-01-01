import type { Page } from "@playwright/test";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const shots = process.env.ALO_SHOTS;

// A word never continues on the next line.
const broken = (page: Page) =>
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
    expect(await broken(page)).toEqual([]);

    // An example is only written into the field, nothing is done yet.
    await page.getByRole("button", { name: "300 ml Wasser" }).click();
    await expect(input).toHaveValue("300 ml Wasser");
    await expect(input).toBeFocused();
    await expect(page.getByRole("button", { name: "300 ml Wasser eintragen" })).toBeVisible();
    await page.getByRole("button", { name: "Eingabe leeren" }).click();
    await expect(input).toHaveValue("");

    // Enter on a local calculation keeps the answer, without starting a personal search.
    await input.fill("1+1=");
    const answer = page.getByRole("region", { name: "Sofortergebnis" });
    await expect(answer.getByText("= 2", { exact: true })).toBeVisible();
    await input.press("Enter");
    await expect(answer.getByText("= 2", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /Auch in deinen Inhalten suchen/ })).toHaveCount(
      0,
    );
    await expect(page.getByText("Noch kein passender Treffer.")).toHaveCount(0);

    // Typing: hits at once, the personal search on a tap.
    await input.fill("Training");
    await expect(page.getByRole("heading", { name: "In Alo" })).toBeVisible();
    await shot("typed");
    expect(await problems(page)).toEqual([]);
    expect(await overflow()).toBeLessThanOrEqual(0);
    expect(await broken(page)).toEqual([]);
    await page.getByRole("button", { name: /Auch in deinen Inhalten suchen/ }).click();
    await expect(page.getByRole("heading", { name: /\d+ Treffer/ })).toBeVisible();
    await shot("found");
    expect(await problems(page)).toEqual([]);
    expect(await overflow()).toBeLessThanOrEqual(0);
    expect(await broken(page)).toEqual([]);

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

for (const width of [320, 360, 390])
  test(`long names stay whole on the tiles, in a wide font too (${width})`, async ({
    member: page,
  }) => {
    (await fillAccount(page)).postfach_items = [];
    await page.setViewportSize({ width, height: 800 });
    await open(page, "/training");
    await page.evaluate(async () => {
      const store = await import("/src/lib/alo-store.ts" as string);
      const history = await import("/src/lib/recent-tool-history.ts" as string);
      for (const id of ["plates", "shopping", "shortcuts"])
        history.rememberRecentTool(store.getAloOwner(), store.getAloOwnerEpoch(), id);
    });
    await page.keyboard.press("Control+k");
    const tiles = page.locator(".search-tiles h4");
    await expect(tiles).toHaveText([
      "Schnellaktionen",
      "Einkaufsliste",
      "Hantelscheiben",
      "Mira",
      "Nexus Chat",
      "Gesundheit",
    ]);
    // Other devices have wider letters than this one.
    await page.addStyleTag({
      content:
        ".global-search :is(h3, h4, small, button) { font-family: 'DejaVu Sans', sans-serif !important; letter-spacing: 0.035em !important }",
    });
    await page.waitForTimeout(shots ? 500 : 0);
    if (shots) await page.screenshot({ path: `${shots}/long-${width}.png` });
    expect(await broken(page)).toEqual([]);
    const input = page.getByRole("searchbox", { name: "Überall suchen" });
    for (const word of ["Training", "Hantelscheiben", "Zwischenablage"]) {
      await input.fill(word);
      await expect(page.getByRole("heading", { name: "In Alo" })).toBeVisible();
      expect(await broken(page)).toEqual([]);
    }
  });
