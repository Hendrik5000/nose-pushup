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
