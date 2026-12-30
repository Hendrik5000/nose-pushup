import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const bars = (page: Page) =>
  page.locator(".alo-shell-dock, .app-homebar").filter({ visible: true });

/** There is no real touch keyboard here, so the test does what the two kinds do to a page. */
const openKeyboard = {
  /** Android makes the page itself smaller. */
  android: (page: Page) => page.setViewportSize({ width: 390, height: 440 }),
  /** An iPhone leaves the page as it is and only reports that less of it can be seen. */
  iphone: (page: Page) =>
    page.evaluate(() => {
      Object.defineProperty(visualViewport, "height", { value: 440, configurable: true });
      visualViewport!.dispatchEvent(new Event("resize"));
    }),
};

async function expectRoomForField(page: Page, field: Locator) {
  await expect(page.locator("html")).toHaveAttribute("data-alo-keyboard", "");
  await expect(bars(page)).toHaveCount(0);
  await expect(field).toBeFocused();
  const box = (await field.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(440);
}

const pages: [string, (page: Page) => Locator][] = [
  ["/ai", (page) => page.getByRole("textbox", { name: "Deine Frage an Mira" })],
  ["/chat", (page) => page.getByRole("textbox", { name: "Nexus Chats durchsuchen" })],
  ["/areas", (page) => page.getByRole("searchbox", { name: "Apps suchen" })],
  ["/browser", (page) => page.getByRole("combobox", { name: "Suchen oder Adresse eingeben" })],
  ["/coach", (page) => page.getByRole("textbox", { name: "Nachricht an den Coach" })],
  ["/profile", (page) => page.getByRole("searchbox", { name: "Einstellungsbereiche durchsuchen" })],
];

for (const [path, find] of pages) {
  test(`${path} makes room for the touch keyboard`, async ({ member: page }) => {
    await page.goto(path);
    const field = find(page).last();
    await expect(bars(page).first()).toBeVisible();
    await field.focus();
    await openKeyboard.android(page);
    await expectRoomForField(page, field);

    // The back key closes the keyboard and leaves the focus in the field.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(bars(page).first()).toBeVisible();
    await expect(page.locator("html")).not.toHaveAttribute("data-alo-keyboard");
  });
}

for (const [path, find] of pages.slice(0, 3)) {
  test(`${path} stays above a keyboard that lies over the page`, async ({ member: page }) => {
    await page.goto(path);
    const field = find(page).last();
    await expect(bars(page).first()).toBeVisible();
    await field.focus();
    await openKeyboard.iphone(page);
    await expectRoomForField(page, field);
  });
}

for (const [path, find] of pages.slice(0, 2)) {
  test(`${path} ignores a stale viewport measurement during programmatic focus`, async ({
    member: page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    const field = find(page).last();
    await expect(bars(page).first()).toBeVisible();
    await expect(page.locator("html")).not.toHaveAttribute("data-alo-keyboard");
    await field.focus();
    // Read the actual shell layout synchronously before the viewport watcher settles the value.
    const measured = await page.evaluate(() => {
      const root = document.documentElement;
      const shell = document.querySelector<HTMLElement>(
        ".alo-mobile-shell[data-alo-mira], .alo-mobile-shell[data-alo-nexus]",
      );
      if (!shell) throw new Error("Chat shell missing");
      const baseline = shell.getBoundingClientRect().height;
      const original = root.style.getPropertyValue("--app-viewport-height");
      root.style.setProperty("--app-viewport-height", "524px");
      const stale = shell.getBoundingClientRect().height;
      root.style.setProperty("--app-viewport-height", original);
      return { baseline, stale };
    });
    expect(measured.baseline).toBeGreaterThan(800);
    expect(measured.stale).toBe(measured.baseline);
    await expect(bars(page).first()).toBeVisible();
  });
}

test("a small window without a field in use keeps its dock", async ({ member: page }) => {
  await page.goto("/ai");
  await expect(bars(page).first()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 440 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.cssText))
    .toContain("--app-viewport-height: 440px");
  await expect(bars(page).first()).toBeVisible();
});
