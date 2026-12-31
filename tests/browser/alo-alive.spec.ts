import type { Page } from "@playwright/test";
import { fromJSON, type SerovalJSON } from "seroval";
import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

test.use({ reducedMotion: "no-preference" });

/** Every beat the phone would have felt. */
async function feel(page: Page) {
  await page.addInitScript(() => {
    const beats: unknown[] = [];
    Object.assign(window, { beats });
    // 0 ends a vibration, such as a ringtone that is not playing.
    navigator.vibrate = (pattern) => pattern === 0 || beats.push(pattern) > 0;
  });
  return () => page.evaluate(() => (window as unknown as { beats: unknown[] }).beats);
}

/** Lights appear for half a second, so they are counted as they are added. */
const countLights = (page: Page) =>
  page.evaluate(() => {
    const seen = { light: 0, sparks: 0 };
    Object.assign(window, { seen });
    new MutationObserver((changes) => {
      for (const { addedNodes } of changes)
        for (const node of addedNodes)
          if (node instanceof Element) {
            if (node.matches(".alo-touch-light")) seen.light++;
            if (node.matches(".alo-sparks")) seen.sparks++;
          }
    }).observe(document.body, { childList: true });
  });
const lights = (page: Page) =>
  page.evaluate(() => (window as unknown as { seen: { light: number; sparks: number } }).seen);

test("a touch gives light and a tick, a choice a second beat, and nothing is left behind", async ({
  member: page,
}) => {
  await fillAccount(page).then((tables) => {
    tables.postfach_items = [];
  });
  const beats = await feel(page);
  await open(page, "/battle");
  await countLights(page);
  const sprint = page.getByRole("button", { name: /^60s Sprint/ });
  await sprint.click();
  await expect(sprint).toHaveAttribute("aria-pressed", "true");
  await expect.poll(beats).toEqual([10, [6, 35, 16]]);
  expect(await lights(page)).toEqual({ light: 1, sparks: 0 });
  await expect(page.locator(".alo-touch-light")).toHaveCount(0);

  // Choosing it again changes nothing, so there is no second beat. A key gives light only.
  await sprint.click();
  await expect.poll(beats).toEqual([10, [6, 35, 16], 10]);
  await sprint.press("Enter");
  await expect.poll(async () => (await lights(page)).light).toBe(3);
  expect(await beats()).toHaveLength(3);
});

test("a long press ticks once, for its menu, and not again when it is let go", async ({
  member: page,
}) => {
  const beats = await feel(page);
  await open(page, "/areas");
  await page.getByRole("link", { name: "App-Bibliothek", exact: true }).first().hover();
  await page.mouse.down();
  await expect(page.getByRole("dialog", { name: "Schnellaktionen" })).toBeVisible();
  await page.mouse.up();
  await page.waitForTimeout(100);
  expect(await beats()).toEqual([10]);
});

test("less motion stops the light but not the tick, no vibration stops the tick", async ({
  member: page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("alo-local:a11y-prefs", JSON.stringify({ motion: "reduced" })),
  );
  const beats = await feel(page);
  await open(page, "/battle");
  await countLights(page);
  await page.getByRole("button", { name: /^60s Sprint/ }).click();
  await expect.poll(beats).toEqual([10, [6, 35, 16]]);
  await page.evaluate(() => localStorage.setItem("np-haptics", "0"));
  await page.getByRole("button", { name: /^Zuerst 30/ }).click();
  await expect(page.getByRole("button", { name: /^Zuerst 30/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(await beats()).toHaveLength(2);
  expect(await lights(page)).toEqual({ light: 0, sparks: 0 });
});

test("the calm setting a person chose has no light, one chosen for a modest device has", async ({
  member: page,
}) => {
  for (const auto of [false, true]) {
    await open(page, "/battle");
    await page.evaluate((own) => {
      document.documentElement.dataset.aloMotion = "subtle";
      document.documentElement.toggleAttribute("data-alo-motion-auto", own);
    }, auto);
    await countLights(page);
    await page.getByRole("button", { name: /^60s Sprint/ }).click();
    await expect(page.getByRole("button", { name: /^60s Sprint/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect((await lights(page)).light).toBe(auto ? 1 : 0);
  }
});

test("each area has its own colour", async ({ member: page }) => {
  const colours = new Set<string>();
  for (const [path, area] of [
    ["/training", "training"],
    ["/battle", "play"],
    ["/clubs", "people"],
    ["/health", "health"],
  ]) {
    await open(page, path);
    await expect(page.locator("html")).toHaveAttribute("data-alo-area", area);
    colours.add(
      await page
        .locator("main")
        .first()
        .evaluate((element) => getComputedStyle(element).backgroundImage),
    );
  }
  expect(colours.size).toBe(4);
});

const picture = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#3b82f6"/><circle cx="400" cy="300" r="180" fill="#fde68a"/></svg>`,
);

for (const colorScheme of ["light", "dark"] as const)
  test(`a picture is made in glowing light and develops out of it (${colorScheme})`, async ({
    member: page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 390, height: 844 });
    let finish = () => {};
    const done = new Promise<void>((resolve) => (finish = resolve));
    let show = () => {};
    const loaded = new Promise<void>((resolve) => (show = resolve));
    await page.route("**/_serverFn/**", async (route) => {
      const body = route.request().postData();
      const sent = body && (fromJSON(JSON.parse(body) as SerovalJSON) as { data?: object });
      const data = (sent && sent.data) as { capability?: string; requestId?: string } | undefined;
      if (!data?.capability)
        return route.fulfill({
          json: {
            result: { available: true, reason: "", models: [], capabilities: [] },
            context: {},
          },
        });
      await done;
      return route.fulfill({
        json: {
          result: {
            id: data.requestId,
            capability: data.capability,
            model: "test",
            kind: "image",
            url: "https://im.runware.ai/image/test.svg",
          },
          context: {},
        },
      });
    });
    await page.route("https://im.runware.ai/**", async (route) => {
      await loaded;
      await route.fulfill({ body: picture, contentType: "image/svg+xml" });
    });
    await open(page, "/ai");
    await page.getByRole("button", { name: /KI-Zugang einrichten/ }).click();
    // The missing access is open already, media lies in the row below it.
    await expect(page.getByRole("dialog", { name: "KI-Anbieter" })).toBeVisible();
    await page.keyboard.press("Escape");
    await page
      .getByRole("button", { name: /Text und Medien/ })
      .first()
      .click();
    const dialog = page.getByRole("dialog", { name: /Runware/ });
    await dialog.getByLabel("Fähigkeit").selectOption("image-generation");
    await dialog.getByLabel("Dein Auftrag").fill("Ein Leuchtturm im Morgennebel");
    await dialog.getByRole("button", { name: "Auftrag & Kosten prüfen" }).click();
    await dialog.getByRole("button", { name: /Kostenpflichtig starten/ }).click();
    const making = dialog.locator(".mc-creating");
    await expect(making.getByRole("status")).toHaveText("Mira malt dein Bild");
    await expect(making).toContainText("Ein Leuchtturm im Morgennebel");
    const loops = () =>
      page.evaluate(
        () =>
          document
            .getAnimations()
            .filter(
              (one) =>
                one.playState === "running" &&
                (one as CSSAnimation).animationName?.startsWith("mc-"),
            ).length,
      );
    expect(await loops()).toBeGreaterThan(10);
    await expect(making.locator(".mc-frame")).toBeInViewport({ ratio: 0.95 });

    finish();
    await expect(making).toHaveCount(0);
    const result = dialog.locator(".mc-picture");
    await expect(result).toHaveAttribute("data-state", "loading");
    await result.scrollIntoViewIfNeeded();
    show();
    await expect(result).toHaveAttribute("data-state", "ready");
    await expect(result.getByRole("img", { name: "Mira-Medienergebnis" })).toBeVisible();
    // The light is for the making; afterwards everything is still.
    await expect.poll(loops).toBe(0);
  });
