import { createRequire } from "node:module";
import type { Page } from "@playwright/test";
import type { AxeResults } from "axe-core";
import { expect } from "./fixtures";
import { inspectIconScreenshot } from "./icon-contrast";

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
  // Reuse only the injected library within the same document. Run all axe
  // checks anew on every invocation, including after any user interaction.
  const scan = (installed: boolean) =>
    page.evaluate(async (installed) => {
      const realm = globalThis as unknown as {
        axe?: typeof import("axe-core");
        __aloInjectedAxe?: typeof import("axe-core");
      };
      if (installed && typeof realm.axe?.run === "function") realm.__aloInjectedAxe = realm.axe;
      if (!realm.axe || realm.__aloInjectedAxe !== realm.axe) return null;
      return (await realm.axe.run(document, {
        resultTypes: ["violations"],
        // The frame of a foreign page in the Alo browser is not ours.
        iframes: false,
        // Wants the whole text of a row in its name; `misnamed` checks what someone would say.
        rules: { "label-content-name-mismatch": { enabled: false } },
      })) as AxeResults;
    }, installed);
  let result = await scan(false);
  if (!result) {
    await page.addScriptTag({ path: axeFile });
    result = await scan(true);
  }
  if (!result) throw Error("Accessibility library could not be initialized.");
  const { violations } = result;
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
  let findings: string[] = [];
  // A part that loads while the picture is taken or read would be looked for where it is not drawn.
  await expect(async () => {
    const before = await places();
    // Judged is the look at rest, not a tile that is still fading in.
    const picture = (await page.screenshot({ animations: "disabled" })).toString("base64");
    ({ findings } = await page.evaluate(inspectIconScreenshot, { picture }));
    expect(await places()).toEqual(before);
  }).toPass({ timeout: 10_000 });
  return findings;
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
