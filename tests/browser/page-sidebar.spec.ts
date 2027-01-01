import type { Page } from "@playwright/test";
import { problems } from "./checks";
import { fillMira } from "./filled-mira";
import { expect, test } from "./fixtures";

const opener = (page: Page) => page.getByRole("button", { name: "Bereichsmenü einblenden" });
const closer = (page: Page) => page.getByRole("button", { name: "Bereichsmenü schließen" });
const menu = (page: Page) => page.getByRole("navigation", { name: "Mira-Menü" });

async function openMenu(page: Page) {
  await fillMira(page, () => "Gern.");
  await page.goto("/ai");
  await expect(page.getByRole("textbox", { name: "Deine Frage an Mira" })).toBeVisible();
  await opener(page).click();
  await expect(menu(page)).toBeVisible();
}

test("a saved chat opens straight from the menu and is marked there", async ({ member: page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openMenu(page);
  const chat = menu(page).getByRole("button", { name: /Hafen/ });
  await expect(chat).not.toHaveAttribute("aria-current");
  await chat.click();
  await expect(chat).toHaveAttribute("aria-current", "true");
  await expect(page.locator(".mi-turn").first()).toBeVisible();
  await expect(menu(page).locator(".alo-page-sidebar-recent")).toHaveCount(4);
});

test("one button at a time opens or closes the menu, and the keyboard follows it", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openMenu(page);
  await expect(page.locator(".studio-desktop-sidebar-toggle")).toBeHidden();
  await expect(closer(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(opener(page)).toBeFocused();
});

for (const width of [320, 390, 1280])
  for (const colorScheme of ["light", "dark"] as const)
    test(`the menu is readable and fits, ${width} ${colorScheme}`, async ({ member: page }) => {
      await page.addInitScript(
        (theme) => localStorage.setItem("np-theme", theme),
        colorScheme === "light" ? "daylight" : "glacier",
      );
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height: width === 1280 ? 900 : 700 });
      await openMenu(page);
      const mark = menu(page).locator(".alo-page-sidebar-mark [data-mira-dock-mark]");
      await expect(mark).toBeVisible();
      await expect(mark).toHaveAttribute("viewBox", "0 0 24 24");
      const dock = page.locator(
        '[aria-label="Alo-Dock"] a[aria-label="Mira"] [data-mira-dock-mark]',
      );
      const shape = (node: Element) =>
        Array.from(node.querySelectorAll("path")).map((path) => path.getAttribute("d"));
      if (await dock.count())
        expect(await mark.evaluate(shape)).toEqual(await dock.evaluate(shape));
      expect(
        await mark
          .locator("stop")
          .evaluateAll((stops) =>
            stops.every((stop) => getComputedStyle(stop).stopColor !== "rgb(0, 0, 0)"),
          ),
      ).toBe(true);
      const sideways = await menu(page).evaluate((nav) =>
        [nav, ...nav.querySelectorAll(".alo-page-sidebar-scroll, a, .alo-page-sidebar-link")]
          .filter((part) => part.scrollWidth > part.clientWidth + 1)
          .map((part) => part.className),
      );
      expect(sideways).toEqual([]);
      if (process.env.SHOTS)
        await page.screenshot({ path: `${process.env.SHOTS}/${width}-${colorScheme}.png` });
      expect(await problems(page)).toEqual([]);
    });

for (const [path, name] of [
  ["/chat", "Nexus-Menü"],
  ["/health", "Alo Health-Menü"],
  ["/gta6", "GTA VI Hub-Menü"],
  ["/mira-agent", "Mira-Menü"],
])
  test(`the menu of ${path} fits as well`, async ({ member: page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await page.goto(path);
    await opener(page).click();
    const nav = page.getByRole("navigation", { name });
    await expect(nav).toBeInViewport({ ratio: 1 });
    expect(await nav.evaluate((part) => part.scrollWidth - part.clientWidth)).toBeLessThan(2);
    await expect(nav.getByText("Letzte Chats")).toHaveCount(0);
    if (process.env.SHOTS)
      await page.screenshot({ path: `${process.env.SHOTS}/${path.slice(1)}.png` });
    await closer(page).click();
    await expect(opener(page)).toBeVisible();
  });

test("only the open part of the GTA VI Hub is marked", async ({ member: page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/gta6");
  await opener(page).click();
  const marked = page.locator('.alo-page-sidebar-link[data-active="true"]');
  await expect(marked).toHaveText(["Start"]);
  await page
    .getByRole("navigation", { name: "GTA VI Hub-Menü" })
    .getByRole("link", { name: "Karte" })
    .click();
  await expect(marked).toHaveText(["Karte"]);
});
