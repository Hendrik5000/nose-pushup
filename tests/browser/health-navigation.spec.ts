import { expect, test } from "./fixtures";
import { open } from "./checks";

for (const { width, style } of [
  { width: 320, style: "hig" },
  { width: 390, style: "performance" },
  { width: 1280, style: "hig" },
]) {
  test(`Health tabs preserve their selection and keyboard focus (${width}, ${style})`, async ({
    member: page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript((value) => localStorage.setItem("np-design-style", value), style);
    const tabs = page.getByRole("tablist", { name: "Gesundheitsbereiche" });
    await open(page, "/health#health-sleep", async () => {
      await expect(tabs.getByRole("tab", { name: "Schlaf" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
    });
    await expect(
      page.locator(
        style === "performance" ? "main.sport-health-page" : "main.health-classic-dashboard",
      ),
    ).toBeVisible();
    const sleep = tabs.getByRole("tab", { name: "Schlaf" });
    const sources = tabs.getByRole("tab", { name: "Quellen" });
    const today = tabs.getByRole("tab", { name: "Heute" });
    await expect(tabs.locator('[tabindex="0"]')).toHaveCount(1);
    await sleep.focus();
    await sleep.press("End");
    await expect(sources).toBeFocused();
    await expect(sources).toHaveAttribute("aria-selected", "true");
    await expect(page).toHaveURL(/#health-sources$/);
    await sources.press("ArrowRight");
    await expect(today).toBeFocused();
    await expect(today).toHaveAttribute("aria-selected", "true");
    await expect(page).toHaveURL(/#health-today$/);
    await tabs.getByRole("tab", { name: "Aktivität" }).click();
    await expect(page).toHaveURL(/#health-activity$/);
    await page.reload();
    await expect(tabs.getByRole("tab", { name: "Aktivität" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.locator("#health-panel-aktivitaet")).toBeVisible();
    await page.evaluate(() => {
      window.location.hash = "constructor";
    });
    await expect(today).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#health-panel-heute")).toBeVisible();
  });
}
