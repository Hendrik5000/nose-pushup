import { expect, test } from "./fixtures";
import { open } from "./checks";

for (const { width, style } of [
  { width: 320, style: "hig" },
  { width: 390, style: "performance" },
  { width: 1280, style: "hig" },
]) {
  test(`Health dock and visible section stay aligned (${width}, ${style})`, async ({
    member: page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript((value) => localStorage.setItem("np-design-style", value), style);
    const tabs = page.locator("nav.alo-context-tabbar");
    const active = tabs.locator('[aria-current="page"]');
    await open(page, "/health#health-sleep", async () => {
      await expect(active).toHaveText("Schlaf");
    });
    await expect(page.locator("#health-panel-schlaf")).toBeVisible();
    await expect(page.locator(".health-category-nav:visible")).toHaveCount(0);
    await tabs.getByRole("link", { name: "Aktivität" }).click();
    await expect(page).toHaveURL(/#health-activity$/);
    await expect(active).toHaveText("Aktivität");
    await page.reload();
    await expect(active).toHaveText("Aktivität");
    await expect(page.locator("#health-panel-aktivitaet")).toBeVisible();
    await tabs.getByRole("link", { name: "Heute" }).focus();
    await tabs.getByRole("link", { name: "Heute" }).press("Enter");
    await expect(active).toHaveText("Heute");
    await expect(page.locator("#health-panel-heute")).toBeVisible();
    await page.getByRole("button", { name: "Werte erfassen", exact: true }).click();
    const entry = page.locator("#health-entry");
    await expect(entry).toHaveAttribute("open", "");
    await expect(active).toHaveText("Erfassen");
    await entry.locator("summary").click();
    await expect(entry).not.toHaveAttribute("open", "");
    await tabs.getByRole("link", { name: "Erfassen" }).click();
    await expect(entry).toHaveAttribute("open", "");
    await expect(active).toHaveText("Erfassen");
    await page.evaluate(() => {
      window.location.hash = "constructor";
    });
    await expect(active).toHaveText("Heute");
    await expect(page.locator("#health-panel-heute")).toBeVisible();
  });
}
