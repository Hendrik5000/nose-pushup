import type { Page } from "@playwright/test";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

/** Strong or weak, whatever machine the test itself runs on. */
const runOn = (page: Page, deviceMemory: number) =>
  page.addInitScript((memory) => {
    Object.defineProperty(navigator, "deviceMemory", { value: memory, configurable: true });
    Object.defineProperty(navigator, "hardwareConcurrency", { value: 8, configurable: true });
  }, deviceMemory);

const wish = (page: Page, wishes: object) =>
  page.addInitScript((value) => {
    localStorage.setItem("alo-local:a11y-prefs", value);
  }, JSON.stringify(wishes));

/** How many visible elements blur what lies behind them. */
const blurred = (page: Page) =>
  page.evaluate(
    () =>
      [...document.querySelectorAll("*")].filter(
        (one) => one.checkVisibility() && getComputedStyle(one).backdropFilter !== "none",
      ).length,
  );

const html = (page: Page) => page.locator("html");

test("a strong device keeps the glass, a weak one gets solid surfaces", async ({
  member: page,
}) => {
  await runOn(page, 8);
  await open(page, "/health");
  await expect(html(page)).not.toHaveAttribute("data-alo-effects");
  expect(await blurred(page)).toBeGreaterThan(0);
  await runOn(page, 1);
  await open(page, "/health");
  await expect(html(page)).toHaveAttribute("data-alo-effects", "reduced");
  expect(await blurred(page)).toBe(0);
});

for (const colorScheme of ["light", "dark"] as const)
  for (const width of [320, 1280])
    test(`fewer effects leave every page readable (${colorScheme}, ${width} px)`, async ({
      member: page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height: 780 });
      await fillAccount(page);
      await wish(page, { effects: "reduced" });
      for (const path of ["/ai", "/training", "/health", "/chat", "/profile"])
        await open(page, path, async () => {
          expect(await blurred(page), path).toBe(0);
          expect(await problems(page), path).toEqual([]);
        });
    });

test("the choice in the settings works at once and stays", async ({ member: page }) => {
  await runOn(page, 1);
  await open(page, "/settings/alo-lokal");
  const effects = page.getByRole("group", { name: "Effekte" });
  const row = page.locator(".settings-fold > summary").filter({ hasText: "Effekte" });
  await row.click();
  await expect(effects.getByRole("button", { name: "Automatisch" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(html(page)).toHaveAttribute("data-alo-effects", "reduced");
  await effects.getByRole("button", { name: "Volle Effekte" }).click();
  await expect(html(page)).not.toHaveAttribute("data-alo-effects");
  await page.reload();
  await row.click();
  await expect(effects.getByRole("button", { name: "Volle Effekte" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(html(page)).not.toHaveAttribute("data-alo-effects");
});

test.describe("Alo's own switch, while the system allows movement", () => {
  test.use({ reducedMotion: "no-preference" });

  test("nothing glides or loops any more, and the way through Alo still works", async ({
    member: page,
  }) => {
    await wish(page, { motion: "reduced" });
    await open(page, "/ai");
    await expect(html(page)).toHaveAttribute("data-alo-motion", "reduced");
    const dock = page.getByRole("navigation", { name: "Alo-Dock" });
    for (const [name, path] of [
      ["Nexus", "/chat"],
      ["Mira", "/ai"],
    ]) {
      await dock.getByRole("link", { name }).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      // By role: Nexus is no `main` element, so the element would be that of the page before.
      await expect(page.getByRole("main").first()).toBeVisible();
      const moving = await page.evaluate(() =>
        document
          .getAnimations()
          .filter((one) => Number(one.effect?.getComputedTiming().activeDuration) > 1)
          .map((one) => (one as CSSAnimation).animationName ?? "script"),
      );
      expect(moving, path).toEqual([]);
    }
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("searchbox", { name: "Überall suchen" })).toBeVisible();
  });
});

test("no style waits for a font from elsewhere", async ({ member: page }) => {
  const elsewhere: string[] = [];
  page.on("request", (request) => {
    const { hostname } = new URL(request.url());
    if (["font", "stylesheet"].includes(request.resourceType()) && hostname !== "127.0.0.1")
      elsewhere.push(request.url());
  });
  for (const style of ["hig", "performance"]) {
    await page.addInitScript((id) => localStorage.setItem("np-design-style", id), style);
    await open(page, "/training");
    await expect(html(page)).toHaveAttribute("data-design-style", style);
  }
  expect(elsewhere).toEqual([]);
});
