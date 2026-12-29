import type { Page } from "@playwright/test";
import { problems } from "./checks";
import { expect, test } from "./fixtures";

const shots = process.env.ALO_SHOTS;
const film = (page: Page) => page.getByRole("dialog", { name: "Alo in einer halben Minute" });

test.use({ newcomer: true });

test("the first start shows the film, by itself and only once", async ({ guest: page }) => {
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 320, height: 640 });
  const resume = film(page).getByRole("button", { name: "Weiterspielen" });
  // The development server may reload the page once while it prepares its packages.
  await expect(async () => {
    await page.goto("/auth");
    await expect(film(page).getByRole("img", { name: "Teil 1 von 8" })).toBeVisible();
    await expect(film(page).getByRole("img", { name: "Teil 2 von 8" })).toBeVisible();
    await film(page).getByRole("button", { name: "Anhalten" }).click({ timeout: 2_000 });
    await page.waitForTimeout(5_500);
    await expect(film(page).getByRole("img", { name: "Teil 2 von 8" })).toBeVisible();
    await expect(resume).toBeVisible();
  }).toPass();
  await resume.click();
  await expect(film(page).getByRole("img", { name: "Teil 3 von 8" })).toBeVisible();

  await page.keyboard.press("ArrowRight");
  await expect(film(page).getByRole("img", { name: "Teil 4 von 8" })).toBeVisible();
  await film(page).getByRole("button", { name: "Überspringen" }).click();
  await expect(film(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Willkommen zurück" })).toBeVisible();
  await page.waitForTimeout(1_500);
  await expect(film(page)).toHaveCount(0);

  await page.getByRole("button", { name: "Was ist Alo? Film ansehen" }).click();
  await expect(film(page)).toBeVisible();
});

test("with less motion one leafs through the film, readable at every size", async ({
  guest: page,
}) => {
  test.setTimeout(90_000);
  for (const [width, height] of [
    [320, 568],
    [844, 390],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/auth");
    await expect(film(page)).toBeVisible();
    await expect(film(page).getByRole("button", { name: "Anhalten" })).toHaveCount(0);
    for (let part = 1; part <= 8; part++) {
      await expect(film(page).getByRole("img", { name: `Teil ${part} von 8` })).toBeVisible();
      if (shots) await page.screenshot({ path: `${shots}film-${width}-${part}.png` });
      const tight = await film(page).evaluate((box) => {
        const words = box.querySelector(".alo-film-part:last-of-type .alo-film-words")!;
        const scene = box.querySelector(".alo-film-part:last-of-type .film-scene")!;
        const [a, b] = [words, scene].map((node) => node.getBoundingClientRect());
        const beside = b.left >= a.right - 1;
        return (
          a.right > innerWidth + 1 || b.right > innerWidth + 1 || (!beside && b.top < a.bottom - 1)
        );
      });
      expect([width, part, tight]).toEqual([width, part, false]);
      if (part === 2) expect(await problems(page)).toEqual([]);
      if (part < 8) await film(page).getByRole("button", { name: "Weiter" }).click();
    }
    await expect(film(page).getByRole("button", { name: "Los geht’s" })).toBeVisible();
    await film(page).getByRole("button", { name: "Noch einmal ansehen" }).click();
    await expect(film(page).getByRole("img", { name: "Teil 1 von 8" })).toBeVisible();
  }
});

test("a feature introduces itself when first opened, then never again", async ({
  member: page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/health");
  const health = page.getByRole("dialog", { name: "Deine Gesundheit" });
  await expect(health).toBeVisible();
  if (shots) await page.waitForTimeout(3_500);
  if (shots) await page.screenshot({ path: `${shots}intro-health.png` });
  expect(await problems(page)).toEqual([]);
  await health.getByRole("button", { name: "Los geht’s" }).click();
  await expect(health).toHaveCount(0);
  await page.reload();
  await expect(page.locator("h1").first()).toBeVisible();
  await page.waitForTimeout(2_000);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.goto("/tools?tool=shopping");
  const list = page.getByRole("dialog", { name: "Einkaufsliste" });
  await expect(list.getByRole("region", { name: "Einkaufsliste kurz erklärt" })).toBeVisible();
  if (shots) await page.waitForTimeout(3_500);
  if (shots) await page.screenshot({ path: `${shots}intro-tool.png` });
  await list.getByRole("button", { name: "Verstanden" }).click();
  await expect(list.getByRole("region", { name: "Einkaufsliste kurz erklärt" })).toHaveCount(0);

  await page.goto("/season");
  await page.getByRole("button", { name: "Keine Einführungen mehr zeigen" }).click();
  await page.goto("/run");
  await expect(page.locator("h1").first()).toBeVisible();
  await page.waitForTimeout(2_000);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("an introduction never covers something that was already begun", async ({ member: page }) => {
  await page.goto("/season");
  await page.getByRole("button", { name: "Los geht’s" }).click();
  // Goes to the page inside the app and touches it before the introduction is due.
  await page.evaluate(() => {
    history.pushState({}, "", "/run");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await page.waitForURL("**/run");
  await page.evaluate(() =>
    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })),
  );
  await expect(page.locator("h1").first()).toBeVisible();
  await page.waitForTimeout(2_000);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("the film goes before the first steps of a new account", async ({ member: page }) => {
  await page.addInitScript(() => {
    for (const key of Object.keys(localStorage))
      if (key.startsWith("nose-push:tour-seen")) localStorage.removeItem(key);
  });
  await page.goto("/ai");
  await film(page).getByRole("button", { name: "Überspringen" }).click();
  await expect(page.getByRole("dialog", { name: "So sieht dein Alo aus" })).toBeVisible();
});
