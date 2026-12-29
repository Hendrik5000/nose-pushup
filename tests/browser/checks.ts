import { createRequire } from "node:module";
import type { Page } from "@playwright/test";
import type { AxeResults } from "axe-core";
import { expect } from "./fixtures";

const axeFile = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

/** Opens a page. A cold dev server may reload it once in between, so only that is repeated. */
export async function open(page: Page, path: string, look?: () => Promise<void>) {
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
  const places = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("a svg, button svg")].map((icon) => {
        const { left, top } = icon.getBoundingClientRect();
        return `${left} ${top}`;
      }),
    );
  let picture = "";
  // A part that loads while the picture is taken would be looked for where it is not drawn yet.
  await expect(async () => {
    const before = await places();
    // Judged is the look at rest, not a tile that is still fading in.
    picture = (await page.screenshot({ animations: "disabled" })).toString("base64");
    expect(await places()).toEqual(before);
  }).toPass({ timeout: 10_000 });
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

/** Everything on the open page that somebody could not read, see or name. */
export const problems = async (page: Page) => [
  ...(await findings(page)),
  ...(await misnamed(page)),
  ...(await faintIcons(page)),
];
