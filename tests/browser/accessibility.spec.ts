import { open, problems } from "./checks";
import { expect, test } from "./fixtures";

const pages = [
  "/ai",
  "/ai#playground",
  "/chat",
  "/areas",
  "/dashboard",
  "/training",
  "/exercises",
  "/programs",
  "/coach",
  "/calisthenics",
  "/run",
  "/health",
  "/tools",
  "/postfach",
  "/news",
  "/battle",
  "/battle-league",
  "/leaderboard",
  "/season",
  "/clubs",
  "/mira-devices",
  "/mira-agent",
  "/alo-code",
  "/games",
  "/gta6",
  "/alarm",
  "/browser",
  "/profile",
  "/settings/appearance",
  "/settings/apps/mira",
  "/settings/apps/health",
  "/marketplace",
  "/football",
  "/sports",
];

for (const [scheme, theme] of [
  ["light", "glacier"],
  ["dark", "glacier"],
  // The brightest accent on white is the hardest case for text in the accent colour.
  ["light", "contrast"],
] as const)
  for (const half of [0, 1])
    test(`pages have readable text, names and landmarks (${theme}, ${scheme}, ${half + 1}/2)`, async ({
      member: page,
    }) => {
      test.setTimeout(150_000);
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.addInitScript(
        ([mode, name]) => {
          localStorage.setItem("alo-theme-mode", mode);
          localStorage.setItem("np-theme", name);
        },
        [scheme, theme],
      );
      for (const path of pages.filter((_, index) => index % 2 === half)) {
        let found: string[] = [];
        await open(page, path, async () => {
          // Loaded on demand, so without waiting the page behind it might be checked instead.
          if (path.endsWith("#playground"))
            await expect(page.getByRole("dialog", { name: "Playground" })).toBeVisible();
          found = await problems(page);
        });
        expect.soft(found, path).toEqual([]);
      }
    });

test("the skip link leads into the content of every page", async ({ member: page }) => {
  test.setTimeout(120_000);
  for (const path of ["/training", "/chat", "/ai", "/browser", "/mira-devices", "/marketplace"]) {
    await page.goto(path);
    const content = page.locator('main:visible, [role="main"]:visible').first();
    await expect(content).toBeVisible();
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    const link = page.getByRole("link", { name: "Zum Inhalt springen" });
    await link.focus();
    await page.keyboard.press("Enter");
    await expect(content, path).toBeFocused();
    await page.keyboard.press("Tab");
    expect(
      await content.evaluate((element) => element.contains(document.activeElement)),
      path,
    ).toBe(true);
  }
});

test("Ctrl+K puts the cursor into the search and Escape gives the focus back", async ({
  member: page,
}) => {
  await open(page, "/training");
  const start = page.getByRole("link", { name: "Training starten" });
  await start.focus();
  await expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("searchbox", { name: "Überall suchen" })).toBeFocused({
      timeout: 1_000,
    });
  }).toPass();
  // A second press inside the open window must not forget where it came from.
  await page.keyboard.press("Control+k");
  await page.keyboard.press("Escape");
  await expect(start).toBeFocused();
});

test("the keyboard focus never stops underneath the bottom bars", async ({ member: page }) => {
  for (const path of ["/training", "/battle", "/calisthenics", "/profile"]) {
    await open(page, path);
    const hidden: string[] = [];
    for (let step = 0; step < 40; step++) {
      await page.keyboard.press("Tab");
      const covered = await page.evaluate(async () => {
        const element = document.activeElement;
        if (!element || element === document.body) return null;
        const isCovered = () => {
          const { x, y, width, height } = element.getBoundingClientRect();
          const top = document.elementFromPoint(x + width / 2, y + Math.min(height / 2, 200));
          const bar = top?.closest("nav");
          return !!bar && !bar.contains(element);
        };
        // The page glides to the next element: only where it comes to rest counts.
        for (let still = 0, last = NaN; isCovered() && still < 10; ) {
          await new Promise((done) => requestAnimationFrame(done));
          const { y } = element.getBoundingClientRect();
          still = y === last ? still + 1 : 0;
          last = y;
        }
        return isCovered() ? element.textContent : null;
      });
      if (covered) hidden.push(covered);
    }
    expect(hidden, path).toEqual([]);
  }
});

for (const half of [0, 1])
  test(`text at twice the size still fits the width of a phone (${half + 1}/2)`, async ({
    member: page,
  }) => {
    test.setTimeout(150_000);
    for (const path of pages.filter((_, index) => index % 2 === half)) {
      await open(page, path);
      // Without the fonts of a phone or Mac this wide one is used, on the build server as well.
      await page.addStyleTag({ content: '* { font-family: "DejaVu Sans" !important; }' });
      await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
      // Measuring before the larger text is drawn would find nothing wrong.
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      );
      await expect
        .soft(async () => {
          const extra = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          );
          expect(extra, path).toBeLessThanOrEqual(0);
        })
        .toPass({ timeout: 3_000 });
    }
  });
