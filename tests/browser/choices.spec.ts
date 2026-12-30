import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { open } from "./checks";
import { fillAccount } from "./filled-account";

const shots = process.env.ALO_SHOTS;

/** Where the options of an open list are, and how large the smallest one is. */
const list = (select: Locator) =>
  select.evaluate((node: HTMLSelectElement) => {
    const style = getComputedStyle(node);
    const pen = document.createElement("canvas").getContext("2d")!;
    pen.font = style.font;
    const words = (node.selectedOptions[0]?.label ?? "").trim().split(/\s+/);
    const room = node.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const boxes = [...node.options]
      .map((option) => option.getBoundingClientRect())
      .filter((box) => box.height > 0);
    return {
      open: node.matches(":open"),
      count: boxes.length,
      left: Math.min(...boxes.map((box) => box.left)),
      right: Math.max(...boxes.map((box) => box.right)),
      smallest: Math.min(...boxes.map((box) => box.height)),
      window: window.innerWidth,
      /** Above zero, the longest word of the chosen option would be broken in two. */
      broken: Math.floor(Math.max(...words.map((word) => pen.measureText(word).width)) - room),
    };
  });

const workspace = (button: RegExp) => (page: Page) =>
  page.getByRole("button", { name: button }).first().click();
/** The form for a new action, in the window of the workspace. */
const newAction = async (page: Page) => {
  await workspace(/Tagesübersicht/)(page);
  await page.getByRole("dialog").getByRole("button", { name: /Alle/ }).first().click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Schnellaktionen/ })
    .click();
  const add = page.getByRole("button", { name: "Neue Aktion" });
  await expect(async () => {
    if (await add.isEnabled()) await add.click();
    await expect(page.getByRole("combobox", { name: "Schnellaktion Ablauf" })).toBeVisible({
      timeout: 1500,
    });
  }).toPass();
};
const dialog = "[role=dialog]";
type Place = [path: string, prepare?: (page: Page) => Promise<unknown>, inside?: string];
const PLACES: Place[] = [
  ["/gta6#map"],
  ["/games"],
  ["/tools", workspace(/Schnell speichern/), dialog],
  ["/tools", newAction, dialog],
];

for (const [width, scheme] of [
  [320, "light"],
  [320, "dark"],
  [1280, "light"],
] as const)
  test(`every list opens as Alo's menu inside the window (${width}px, ${scheme})`, async ({
    member: page,
  }) => {
    test.slow();
    (await fillAccount(page)).postfach_items = [];
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.addInitScript((mode) => localStorage.setItem("alo-theme-mode", mode), scheme);
    await page.setViewportSize({ width, height: 844 });
    for (const [path, prepare, inside = "main"] of PLACES) {
      await open(page, path);
      await prepare?.(page);
      const selects = page
        .locator(inside)
        .last()
        .locator("select:enabled")
        .filter({ visible: true });
      // The part inside a window is loaded only when it opens; how long that takes is not judged.
      await expect(selects.first(), `${path} has a list`).toBeVisible({ timeout: 20_000 });
      await page.waitForTimeout(800);
      const count = await selects.count();
      for (let index = 0; index < count; index++) {
        const select = selects.nth(index);
        const name = await select.evaluate(
          (node: HTMLSelectElement) =>
            node.getAttribute("aria-label") ?? node.labels?.[0]?.textContent ?? "ohne Namen",
        );
        const place = `${path} ${name.slice(0, 40)}`;
        await select.scrollIntoViewIfNeeded();
        await select.click();
        await expect.poll(async () => (await list(select)).open, place).toBe(true);
        const box = await list(select);
        expect(box.count, place).toBeGreaterThan(0);
        expect(box.broken, `${place}: whole words`).toBeLessThanOrEqual(0);
        expect(box.smallest, place).toBeGreaterThanOrEqual(44);
        expect(box.left, place).toBeGreaterThanOrEqual(0);
        expect(box.right, place).toBeLessThanOrEqual(box.window);
        if (shots)
          await page.screenshot({
            path: `${shots}/${width}-${scheme}-${place.replace(/[^\wäöüß]+/gi, "-")}.png`,
          });
        await page.keyboard.press("Escape");
        await expect.poll(async () => (await list(select)).open, place).toBe(false);
      }
    }
  });

test("a list is chosen from with the keyboard alone and tells its form", async ({
  member: page,
}) => {
  await open(page, "/tools");
  await newAction(page);
  const select = page.getByRole("combobox", { name: "Schnellaktion Ablauf" });
  await select.focus();
  await page.keyboard.press("Space");
  await expect.poll(async () => (await list(select)).open).toBe(true);
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(select).toHaveValue("mira");
  await expect(select).toBeFocused();
  // Escape closes only the list, not the window it stands in.
  await page.keyboard.press("Space");
  await expect.poll(async () => (await list(select)).open).toBe(true);
  await page.keyboard.press("Escape");
  await expect(select).toBeVisible();
});
