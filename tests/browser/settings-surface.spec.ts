import type { Page } from "@playwright/test";
import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const PAGES = [
  "/profile",
  "/settings/appearance",
  "/settings/notifications",
  "/settings/community",
  "/settings/support",
  "/settings/security",
  "/settings/apps/mira",
  "/settings/apps/health",
  "/settings/apps/games",
  "/alarm",
];

/**
 * What keeps a settings page from being one surface: a canvas in another colour than the page,
 * a section that ends before the edge of the screen, or a section drawn as a box. On a computer
 * sections may stand beside each other; then all of them together reach from side to side.
 */
const breaks = (page: Page, canvas: string) =>
  page.evaluate((canvas) => {
    const wide = document.documentElement.clientWidth;
    const clear = "rgba(0, 0, 0, 0)";
    const name = (element: Element) =>
      element.getAttribute("data-preference") ?? element.className ?? element.tagName;
    const main = [...document.querySelectorAll("main")].find((one) => one.checkVisibility())!;
    const found: string[] = [];
    for (const element of [document.body, main]) {
      const { backgroundColor, backgroundImage } = getComputedStyle(element);
      if (backgroundColor !== canvas || backgroundImage !== "none")
        found.push(`${element.tagName} is ${backgroundColor} ${backgroundImage}`);
    }
    const frame = main.getBoundingClientRect();
    if (frame.left > 0.5 || frame.right < wide - 0.5)
      found.push(`main ${frame.left}–${frame.right}`);
    const sections =
      "[data-preference], .mira-settings > section, .alo-game-settings-row, .alo-alarm-info";
    for (const section of main.querySelectorAll(sections)) {
      if (!section.checkVisibility()) continue;
      const flow = section.closest(".settings-flow, .mira-settings");
      const beside = flow && getComputedStyle(flow).gridTemplateColumns.split(" ").length > 1;
      const { left, right } = section.getBoundingClientRect();
      const { backgroundColor, borderLeftWidth, borderTopLeftRadius } = getComputedStyle(section);
      if (beside) {
        const all = [...flow.children].map((part) => part.getBoundingClientRect());
        const start = Math.min(...all.map((box) => box.left));
        const end = Math.max(...all.map((box) => box.right));
        if (start > 48 || end < wide - 48) found.push(`${name(section)} columns ${start}–${end}`);
      } else if (left > 0.5 || right < wide - 0.5) found.push(`${name(section)} ${left}–${right}`);
      if (backgroundColor !== clear || borderLeftWidth !== "0px" || borderTopLeftRadius !== "0px")
        found.push(`${name(section)} is a box`);
    }
    if (document.documentElement.scrollWidth > wide) found.push("wider than the screen");
    return found;
  }, canvas);

for (const [look, canvas, bar] of [
  ["dark", "rgb(0, 0, 0)", "#000000"],
  ["light", "rgb(255, 255, 255)", "#ffffff"],
] as const) {
  test(`${look} settings are one surface from edge to edge`, async ({ member: page }) => {
    test.slow();
    await fillAccount(page).then((tables) => {
      tables.postfach_items = [];
    });
    await page.addInitScript((mode) => localStorage.setItem("alo-theme-mode", mode), look);
    for (const [width, height] of [
      [390, 844],
      [1280, 860],
    ]) {
      await page.setViewportSize({ width, height });
      for (const path of PAGES) {
        await open(page, path);
        await expect.poll(() => breaks(page, canvas), `${path} at ${width} px`).toEqual([]);
        // The status bar of the phone continues the page.
        await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", bar);
      }
    }
  });
}
