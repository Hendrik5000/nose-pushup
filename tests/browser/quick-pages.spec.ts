import type { Page } from "@playwright/test";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const BACKEND = /alo-browser-test\.invalid\/(?:rest|auth)\//;

/** Every answer of the backend waits until `release` is called. */
async function hold(page: Page) {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  let asked = 0;
  await page.route(BACKEND, async (route) => {
    asked++;
    await released;
    await route.fallback();
  });
  return { release, asked: () => asked };
}

for (const { path, content, leave = "Startseite" } of [
  { path: "/programs", content: "Starter 14" },
  { path: "/season", content: /^Gold-Liga$/ },
  { path: "/battle-league", content: /^\d+\sSiege · \d+\sNiederlagen$/ },
  { path: "/leaderboard", content: /^Dein Platz #\d+/ },
  { path: "/clubs", content: "Sportverein Blankenese" },
  { path: "/health", content: /^4\.200$/ },
  { path: "/chat", content: /^Mia Sommerfeld/, leave: "App-Bibliothek" },
]) {
  test(`${path} opened again shows at once what it showed last, and reads it anew`, async ({
    member: page,
  }) => {
    const tables = await fillAccount(page);
    tables.postfach_items = tables.postfach_items.filter(
      ({ kind }) => kind !== "battle_invitation",
    );
    await page.goto(path);
    const shown = page.locator("main, [role=main]").getByText(content).filter({ visible: true });
    await expect(shown.first()).toBeVisible();

    // Inside the app, as with a tap on the dock: a fresh start of Alo remembers nothing.
    await page.getByRole("link", { name: leave }).first().click();
    await expect(shown.first()).toBeHidden();
    const backend = await hold(page);
    await page.goBack();
    await expect(shown.first()).toBeVisible();
    await expect.poll(backend.asked).toBeGreaterThan(0);
    backend.release();
    await expect(shown.first()).toBeVisible();
  });
}

test("the resting start page asks for few pictures, so that taps and scrolling come first", async ({
  member: page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    const ask = window.requestAnimationFrame.bind(window);
    const count = { frames: 0 };
    Object.assign(window, { aloFrames: count });
    window.requestAnimationFrame = (callback) => {
      count.frames++;
      return ask(callback);
    };
  });
  await page.goto("/");
  await expect(page.locator("main").first()).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(3_000);
  const frames = await page.evaluate(async () => {
    const { aloFrames } = window as unknown as { aloFrames: { frames: number } };
    const before = aloFrames.frames;
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    return aloFrames.frames - before;
  });
  // Fifteen a second for the drifting fog. It was sixty, and the page was busy all the time.
  expect(frames).toBeLessThan(50);
});
