import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const PAGES = [
  "/training",
  "/health",
  "/games",
  "/exercises",
  "/programs",
  "/calisthenics",
  "/tools",
  "/marketplace",
  "/postfach",
  "/news",
  "/battle",
  "/clubs",
  "/season",
  "/leaderboard",
  "/run",
  "/areas",
  "/profile",
  "/settings/community",
];

/** How far the content reaches, and how many controls begin at different places across it. */
const layout = () => {
  const main = [...document.querySelectorAll("main")].find((page) => page.checkVisibility())!;
  const boxes = [...main.querySelectorAll("a, button, h2, section, details, li")]
    .filter((part) => part.checkVisibility())
    .map((part) => part.getBoundingClientRect())
    .filter((box) => box.width > 2 && box.height > 2);
  const rows = [...main.querySelectorAll("a, li")]
    .filter((part) => part.checkVisibility() && !part.closest("header"))
    .map((part) => part.getBoundingClientRect())
    .filter((box) => box.height > 30 && box.height < 110);
  return {
    left: Math.min(...boxes.map((box) => box.left)),
    right: innerWidth - Math.max(...boxes.map((box) => box.right)),
    longestRow: Math.max(0, ...rows.map((box) => box.width)) / innerWidth,
  };
};

for (const [design, width] of [
  ["liquid", 1280],
  ["liquid", 1920],
  ["performance", 1920],
] as const) {
  for (const half of [0, 1]) {
    test(`pages use the whole computer screen without long rows, ${design}, ${width}, part ${half + 1}`, async ({
      member: page,
    }) => {
      test.setTimeout(150_000);
      if (design === "performance")
        await page.addInitScript(() => localStorage.setItem("np-design-style", "performance"));
      await page.setViewportSize({ width, height: 1000 });
      const tables = await fillAccount(page);
      tables.postfach_items = tables.postfach_items.filter(
        ({ kind }) => kind !== "battle_invitation",
      );
      for (const path of PAGES.filter((_, index) => index % 2 === half)) {
        await open(page, path);
        // Both sides: while a page still loads, a single button may already stand at the right.
        await expect
          .poll(
            async () => {
              const { left, right } = await page.evaluate(layout);
              return Math.max(left, right);
            },
            { message: path },
          )
          .toBeLessThan(80);
        const seen = await page.evaluate(layout);
        // A row never runs across the page: rows stand beside each other instead.
        expect.soft(seen.longestRow, path).toBeLessThan(0.62);
        expect.soft(await problems(page), path).toEqual([]);
      }
    });
  }
}

for (const width of [1280, 1920])
  test(`season and ranking stand in two columns (${width})`, async ({ member: page }) => {
    await page.setViewportSize({ width, height: 900 });
    await fillAccount(page).then((tables) => {
      tables.postfach_items = [];
    });
    await open(page, "/season");
    const [own, shop, ranking] = await Promise.all(
      [".alo-season-progress", ".reward-shop", ".alo-season-side > details"].map(async (part) => {
        await expect(page.locator(part)).toBeVisible();
        return (await page.locator(part).boundingBox())!;
      }),
    );
    expect(shop.x).toBeGreaterThan(own.x + own.width);
    expect(Math.abs(shop.x - ranking.x)).toBeLessThan(2);
    expect(shop.y).toBeLessThan(own.y);
    // All rewards fit in one row.
    const tops = await page
      .locator(".reward-shop > ul > li")
      .evaluateAll(
        (all) => new Set(all.map((one) => Math.round(one.getBoundingClientRect().y))).size,
      );
    expect(tops).toBe(1);
    expect(await problems(page)).toEqual([]);

    await open(page, "/leaderboard");
    const choice = page.getByRole("group", { name: "Wertung" });
    await expect(choice.getByRole("button", { name: /XP/ })).toContainText(/\d/);
    // My own numbers stay while another ranking is fetched.
    const wins = choice.getByRole("button", { name: /Siege/ });
    const mine = await wins.innerText();
    await wins.click();
    await expect(wins).toHaveAttribute("aria-pressed", "true");
    expect(await wins.innerText()).toBe(mine);
    expect(await problems(page)).toEqual([]);
    if (process.env.SHOTS) {
      await page.screenshot({ path: `${process.env.SHOTS}/rank-${width}.png` });
      await open(page, "/season");
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${process.env.SHOTS}/season-${width}.png`, fullPage: true });
    }
  });
