import { test, expect } from "./fixtures";
test.describe.configure({ mode: "default", timeout: 120_000 });
for (const width of [320, 390, 1024]) {
  test("Motion settings " + width, async ({ member: page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({
      reducedMotion: "no-preference",
      colorScheme: width === 320 ? "dark" : "light",
    });
    await page.goto("/settings/alo-lokal");
    await page
      .locator(".settings-fold > summary")
      .filter({ hasText: "Bewegung" })
      .click({ timeout: 60_000 });
    const group = page.getByRole("group", { name: "Bewegung", exact: true });
    await expect(group).toBeVisible({ timeout: 60_000 });
    for (const [name, value] of [
      ["Aus", "reduced"],
      ["Dezent", "subtle"],
      ["Dynamisch", "dynamic"],
    ]) {
      const button = group.getByRole("button", { name, exact: true });
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("html")).toHaveAttribute("data-alo-motion", value);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    expect(
      await page.evaluate(
        () => JSON.parse(localStorage.getItem("alo-local:a11y-prefs") ?? "{}").motion,
      ),
    ).toBe("dynamic");
    await expect(group.getByRole("button", { name: "Dynamisch" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.locator(".alo-dock-glider").first()).toHaveCSS(
      "transition-duration",
      /^(0s|0.00001s|1e-05s)$/,
    );
  });
}
test("opening and closing library apps uses the launch point", async ({ member: page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() =>
    localStorage.setItem("alo-local:a11y-prefs", JSON.stringify({ motion: "dynamic" })),
  );
  await page.goto("/areas");
  const app = page.locator('.alo-shell-tile a[href="/health"]').first();
  await expect(app).toBeVisible({ timeout: 60_000 });
  await page.evaluate(() => {
    const original = document.startViewTransition.bind(document);
    document.startViewTransition = (options) => {
      if (typeof options === "object")
        document.documentElement.dataset.lastMotion = options?.types?.join(" ");
      return original(options);
    };
  });
  await app.click();
  await expect(page).toHaveURL(/\/health$/);
  await expect(page.locator("html")).toHaveAttribute("data-last-motion", /alo-launch/);
  await expect(page.getByRole("navigation", { name: "Alo-Dock" })).toBeVisible();
  await expect(page.locator(".alo-shell-library")).toHaveCount(0);
  await page.goBack();
  await expect(page.locator("html")).toHaveAttribute("data-last-motion", /alo-close/);
});
test("day mode persists and recent apps can be cleared", async ({ member: page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/areas");
  const day = page.getByRole("region", { name: "Mein Tag" });
  const last = page.getByRole("region", { name: "Zuletzt geöffnet" });
  await day.locator("summary").click();
  const mode = day.getByRole("combobox", { name: "Tagesansicht" });
  await mode.selectOption("training");
  await page.locator('.alo-shell-tile a[href="/health"]').first().click();
  await expect(page).toHaveURL(/\/health$/);
  await expect(page.getByRole("navigation", { name: "Alo-Dock" })).toBeVisible();
  await expect(page.locator(".alo-shell-library")).toHaveCount(0);
  await page.goBack();
  await day.locator("summary").click();
  await expect(mode).toHaveValue("training");
  await expect(last.locator('a[href="/health"]')).toBeVisible();
  await last.getByRole("button", { name: "Verlauf leeren" }).click();
  await expect(last).toHaveCount(0);
  await expect
    .poll(() => day.evaluate((el) => el.scrollWidth - el.clientWidth))
    .toBeLessThanOrEqual(1);
});
