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
    // The full workout is already on screen; the Island must not repeat it above the ring.
    await expect(page.locator(".alo-island")).toHaveCount(0);
    expect(await problems(page)).toEqual([]);
    await page.screenshot({ path: info.outputPath("active.png") });
    await ring.click();
    await expect(ring).toHaveAttribute("data-kind", "rest");
    await expect(ring).toContainText(/0:(30|2\d)/);
    await expect(menu).toBeVisible();
    await expect(page.locator(".alo-island")).toHaveCount(0);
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
  await page.locator(".alo-workout-ring").click();
  await expect(page.getByRole("button", { name: "Pausieren" })).toBeVisible();
  const ring = await page.locator(".alo-workout-ring").boundingBox();
  const pause = await page.getByRole("button", { name: "Pausieren" }).boundingBox();
  expect(ring!.y + ring!.height).toBeLessThanOrEqual(pause!.y);
  expect(pause!.y + pause!.height).toBeLessThanOrEqual(844);
  expect(await problems(page)).toEqual([]);

  // Wider words, as before the own font has arrived, and a phone whose browser takes its share.
  await page.addStyleTag({ content: ".training-session { word-spacing: 0.75em }" });
  const bottom = () =>
    page
      .getByRole("button", { name: "Pausieren" })
      .evaluate((button) => button.getBoundingClientRect().bottom);
  expect(await bottom()).toBeLessThanOrEqual(844);
  await page.addStyleTag({ content: ".training-session { word-spacing: normal !important }" });
  await page.setViewportSize({ width: 390, height: 700 });
  expect(await bottom()).toBeLessThanOrEqual(700);
});

test("a hold follows the clock and stands still while the effort is asked", async ({
  member: page,
}) => {
  (await fillAccount(page)).postfach_items = [];
  await page.clock.install();
  await open(page, "/workout/plank");
  await page.getByRole("button", { name: "Starten" }).click();
  const save = page.getByRole("button", { name: "Einheit speichern" });
  while (!(await save.isVisible())) await page.clock.runFor(500);
  // Two minutes with a locked phone: not one tick comes, the time still counts.
  await page.clock.fastForward(120_000);
  await page.clock.runFor(1_000);
  const number = page.getByRole("group", { name: "Zahl anpassen" }).getByRole("status");
  await save.click();
  const held = Number((await number.innerText()).match(/\d+/)![0]);
  expect(held).toBeGreaterThanOrEqual(120);
  await page.clock.runFor(10_000);
  await expect(number).toContainText(String(held));

  // Back to it, the seconds go on from there.
  await page.getByRole("button", { name: "Weiter trainieren" }).click();
  await page.clock.runFor(3_000);
  await save.click();
  const after = Number((await number.innerText()).match(/\d+/)![0]);
  expect(after - held).toBeGreaterThanOrEqual(2);
  expect(after - held).toBeLessThanOrEqual(4);
});

test("the count can be put right before it is saved", async ({ member: page }) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  const before = tables.workouts.length;
  await open(page, "/workout/pushup");
  const surface = page.locator("button.training-session-stage");
  await surface.click();
  await expect(page.getByRole("button", { name: "Einheit speichern" })).toBeVisible();
  for (let rep = 0; rep < 3; rep++) {
    await page.waitForTimeout(450);
    await surface.click();
  }
  await page.getByRole("button", { name: "Einheit speichern" }).click();
  await page.getByRole("button", { name: "Eins mehr" }).click();
  await page.getByRole("button", { name: /^4 von 10/ }).click();
  await expect(page.getByRole("region", { name: "Ergebnis" })).toContainText("4");
  expect(tables.workouts).toHaveLength(before + 1);
  expect(tables.workouts.find((row) => row.count === 4 && row.rpe === 4)).toBeTruthy();
});
