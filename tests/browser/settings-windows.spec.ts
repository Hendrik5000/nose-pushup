import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

// Every row of the settings opens a window of its own and closes again.
for (const [path, least] of [
  ["/settings/profile", 2],
  ["/settings/apps", 1],
  ["/settings/appearance", 4],
  ["/settings/community", 4],
  ["/settings/notifications", 2],
  ["/settings/alo-lokal", 6],
  ["/settings/security", 3],
  ["/settings/support", 4],
] as const)
  test(`each row of ${path} opens its own window`, async ({ member: page }) => {
    test.slow();
    await fillAccount(page).then((tables) => {
      tables.postfach_items = [];
    });
    await page.setViewportSize({ width: 320, height: 700 });
    await page.addInitScript(() => localStorage.setItem("alo-theme-mode", "dark"));
    await open(page, path);
    const rows = page.locator("button.settings-fold");
    await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(least);
    for (let i = 0; i < (await rows.count()); i++) {
      const name = await rows.nth(i).locator("strong").innerText();
      await rows.nth(i).click();
      const window = page.getByRole("dialog", { name });
      const body = window.locator(".settings-window-body");
      await expect(body).toBeVisible();
      expect(await problems(page), name).toEqual([]);
      expect(await body.evaluate((one) => one.scrollWidth - one.clientWidth), name).toBe(0);
      if (process.env.ALO_SHOTS)
        await page.screenshot({
          path: `${process.env.ALO_SHOTS}/row-${path.split("/")[2]}-${i}.png`,
        });
      await page.keyboard.press("Escape");
      await expect(window).toHaveCount(0);
    }
  });

// What arrives later moves the window to its new height instead of making it jump.
test("a settings window glides when its content arrives", async ({ member: page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await fillAccount(page).then((tables) => {
    tables.postfach_items = [];
  });
  await open(page, "/settings/community");
  const row = page.getByRole("button", { name: /Gemeinsam spielen/ });
  await expect(row).toBeVisible();
  let arrive = () => {};
  const later = new Promise<void>((done) => (arrive = done));
  await page.route(/\/rest\/v1\//, async (route) => {
    await later;
    await route.fallback();
  });
  // Every height the window is drawn with, from the moment it opens.
  await page.evaluate(() => {
    const seen: number[] = [];
    Object.assign(window, { seen });
    const look = () => {
      const height = document.querySelector<HTMLElement>(".settings-window")?.offsetHeight;
      if (height && seen.at(-1) !== height) seen.push(height);
      requestAnimationFrame(look);
    };
    look();
  });
  await row.click();
  const box = page.locator(".settings-window");
  await expect(box).toBeVisible();
  arrive();
  await page.waitForTimeout(1500);
  const seen = await page.evaluate(() => (window as unknown as { seen: number[] }).seen);
  expect(seen.at(-1)!).toBeGreaterThan(seen[0] + 50);
  // Steps in between, and at the end exactly the height the content needs.
  expect(seen.length).toBeGreaterThan(4);
  const moving = () =>
    box.evaluate((one) => one.getAnimations().filter((m) => m.playState === "running").length);
  await expect.poll(moving).toBe(0);
  expect(await box.evaluate((one: HTMLElement) => one.style.height)).toBe("");
});
