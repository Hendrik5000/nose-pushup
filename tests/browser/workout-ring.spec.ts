import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

for (const scheme of ["light", "dark"] as const)
  test(`the running set fills its ring and the pause empties it (${scheme})`, async ({
    member: page,
  }, info) => {
    const tables = await fillAccount(page);
    tables.postfach_items = [];
    await page.addInitScript((mode) => localStorage.setItem("alo-theme-mode", mode), scheme);
    await page.setViewportSize({ width: 320, height: 700 });
    await open(page, "/workout/pushup?mode=nose&sets=2&reps=3&rest_s=30");
    const ring = page.locator(".alo-workout-ring");
    await expect(ring).toHaveAttribute("data-kind", "idle");
    await expect(ring).toContainText("Noch 3 bis zum Satzziel");
    // A plan that was opened before waits as paused, a new one starts with a tap on the surface.
    const resume = page.getByRole("button", { name: "Fortsetzen" });
    await ((await resume.count()) ? resume : ring).click();
    await expect(ring).toHaveAttribute("data-kind", "active");
    // No menu beside the surface while it is being tapped, and it returns with the pause.
    const menu = page.locator(".app-homebar.alo-context-tabbar");
    await expect(menu).toBeHidden();
    for (const left of [2, 1]) {
      await page.waitForTimeout(700);
      await ring.click();
      await expect(ring).toContainText(`Noch ${left} bis zum Satzziel`);
    }
    // The last repetition ends the set by itself and starts the pause.
    await page.waitForTimeout(700);
    expect(await problems(page)).toEqual([]);
    await page.screenshot({ path: info.outputPath("active.png") });
    await ring.click();
    await expect(ring).toHaveAttribute("data-kind", "rest");
    await expect(ring).toContainText(/0:(30|2\d)/);
    await expect(menu).toBeVisible();
    expect(await problems(page)).toEqual([]);
    await page.screenshot({ path: info.outputPath("rest.png") });

    await page.getByRole("button", { name: "Fortsetzen" }).click();
    for (let rep = 0; rep < 3; rep++) {
      await page.waitForTimeout(700);
      await ring.click();
    }
    await expect(ring).toContainText("Plan geschafft");
    await expect(ring).toContainText("6");
    expect(await problems(page)).toEqual([]);
    await page.screenshot({ path: info.outputPath("done.png") });
  });

test("in the sport look the ring stands above its buttons", async ({ member: page }) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  await page.addInitScript(() => localStorage.setItem("np-design-style", "performance"));
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/workout/pushup?mode=nose&sets=2&reps=3&rest_s=30");
  await page.getByRole("button", { name: /^(Satz starten|Fortsetzen)$/ }).click();
  const ring = await page.locator(".alo-workout-ring").boundingBox();
  const pause = await page.getByRole("button", { name: "Pausieren" }).boundingBox();
  expect(ring!.y + ring!.height).toBeLessThanOrEqual(pause!.y);
  expect(pause!.y + pause!.height).toBeLessThanOrEqual(844);
  expect(await problems(page)).toEqual([]);
});
