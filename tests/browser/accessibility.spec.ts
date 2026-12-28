import { createRequire } from "node:module";
import type { Page } from "@playwright/test";
import type { AxeResults } from "axe-core";
import { expect, test } from "./fixtures";

const axeFile = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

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
  "/battle",
  "/battle-league",
  "/leaderboard",
  "/season",
  "/clubs",
  "/mira-devices",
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

/** Opens a page. A cold dev server may reload it once in between, so only that is repeated. */
async function open(page: Page, path: string, look?: () => Promise<void>) {
  await expect(async () => {
    await page.goto(path);
    await expect(page.locator("h1").first()).toBeAttached();
    await expect(page.locator(".studio-pending")).toHaveCount(0);
    await look?.();
  }).toPass({ timeout: 60_000 });
}

/** What axe-core finds on the page, one line per element. */
async function findings(page: Page) {
  await page.addScriptTag({ path: axeFile });
  const { violations } = await page.evaluate(
    () =>
      (globalThis as unknown as { axe: typeof import("axe-core") }).axe.run(document, {
        resultTypes: ["violations"],
        // The frame of a foreign page in the Alo browser is not ours.
        iframes: false,
        // Wants the whole text of a row in its name; `misnamed` checks what someone would say.
        rules: { "label-content-name-mismatch": { enabled: false } },
      }) as Promise<AxeResults>,
  );
  return violations.flatMap(({ id, nodes }) =>
    nodes.map((node) => `${id}: ${node.target.join(" ")} ${node.failureSummary ?? ""}`),
  );
}

/**
 * Links and buttons whose icon hardly stands out from what is drawn behind it. The clearest icon
 * counts, so a pale arrow at the end of a row is fine.
 */
async function faintIcons(page: Page) {
  const picture = (await page.screenshot()).toString("base64");
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const paint = canvas.getContext("2d")!;
    paint.drawImage(image, 0, 0);
    const luminance = (color: string) => {
      const [red, green, blue] = color.split(",").map((part) => {
        const value = Number(part) / 255;
        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };
    const clearest = new Map<Element, number>();
    for (const icon of document.querySelectorAll("a svg, button:not(:disabled) svg")) {
      const { left, top, right, bottom, width, height } = icon.getBoundingClientRect();
      const control = icon.closest("a, button")!;
      const inView = left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight;
      const drawn = document.elementFromPoint(left + width / 2, top + height / 2);
      if (!inView || width < 8 || !control.contains(drawn)) continue;
      const pixels = paint.getImageData(left, top, width, height).data;
      const colors = new Map<string, number>();
      for (let index = 0; index < pixels.length; index += 4) {
        const color = pixels.slice(index, index + 3).join();
        colors.set(color, (colors.get(color) ?? 0) + 1);
      }
      const ground = luminance([...colors].sort((a, b) => b[1] - a[1])[0][0]);
      const contrasts = [...colors.keys()].map((color) => {
        const ink = luminance(color);
        return (Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05);
      });
      clearest.set(control, Math.max(clearest.get(control) ?? 0, ...contrasts));
    }
    return [...clearest].flatMap(([control, contrast]) =>
      contrast < 3
        ? [
            `icon ${contrast.toFixed(1)}: ${control.getAttribute("aria-label") ?? control.textContent}`,
          ]
        : [],
    );
  }, picture);
}

/** Controls whose first visible words are missing in their name, so voice control misses them. */
const misnamed = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("a[aria-label], button[aria-label]")].flatMap((control) => {
      if (!control.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return [];
      const texts = document.createTreeWalker(control, NodeFilter.SHOW_TEXT);
      for (let node = texts.nextNode(); node; node = texts.nextNode()) {
        // Arrows and other signs around the words are not spoken.
        const words = (node.textContent ?? "").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
        const unspoken = node.parentElement?.closest('[aria-hidden="true"], .sr-only');
        if (unspoken || !node.parentElement?.checkVisibility() || !/\p{L}{3}/u.test(words))
          continue;
        const name = control.getAttribute("aria-label") ?? "";
        return name.toLowerCase().includes(words.toLowerCase()) ? [] : [`${words} ≠ ${name}`];
      }
      return [];
    }),
  );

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
        const found: string[] = [];
        await open(page, path, async () => {
          found.splice(
            0,
            found.length,
            ...(await findings(page)),
            ...(await misnamed(page)),
            ...(await faintIcons(page)),
          );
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
  const start = page.getByRole("link", { name: "Training nach Plan starten" });
  await start.focus();
  await expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("searchbox", { name: "Überall suchen" })).toBeFocused({
      timeout: 1_000,
    });
  }).toPass();
  await page.keyboard.press("Escape");
  await expect(start).toBeFocused();
});

test("the keyboard focus never stops underneath the bottom bars", async ({ member: page }) => {
  for (const path of ["/training", "/battle", "/calisthenics", "/profile"]) {
    await open(page, path);
    const hidden: string[] = [];
    for (let step = 0; step < 40; step++) {
      await page.keyboard.press("Tab");
      const covered = await page.evaluate(() => {
        const element = document.activeElement;
        if (!element || element === document.body) return null;
        const { x, y, width, height } = element.getBoundingClientRect();
        const top = document.elementFromPoint(x + width / 2, y + Math.min(height / 2, 200));
        const bar = top?.closest("nav");
        return bar && !bar.contains(element) ? element.textContent : null;
      });
      if (covered) hidden.push(covered);
    }
    expect(hidden, path).toEqual([]);
  }
});

test("text at twice the size still fits the width of a phone", async ({ member: page }) => {
  test.setTimeout(150_000);
  for (const path of pages) {
    await open(page, path);
    // Without the fonts of a phone or Mac this wide one is used, on the build server as well.
    await page.addStyleTag({ content: '* { font-family: "DejaVu Sans" !important; }' });
    await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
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
