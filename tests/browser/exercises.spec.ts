import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const shots = process.env.ALO_SHOTS;

for (const [width, scheme, design] of [
  [320, "light", "soft"],
  [390, "dark", "soft"],
  [1280, "light", "soft"],
  [390, "dark", "performance"],
] as const)
  test(`the exercises fit, can be read and lead on (${width}px, ${scheme}, ${design})`, async ({
    member: page,
  }) => {
    (await fillAccount(page)).postfach_items = [];
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.addInitScript(
      ([mode, style]) => {
        localStorage.setItem("alo-theme-mode", mode);
        localStorage.setItem("np-design-style", style);
      },
      [scheme, design],
    );
    // Tall enough on the desktop that the calisthenics are not behind the bar at the bottom.
    await page.setViewportSize({ width, height: width === 1280 ? 1200 : 844 });
    await open(page, "/exercises");
    const main = page.locator("main");
    const search = main.getByRole("searchbox", { name: "Übungen durchsuchen" });
    await expect(search).toBeVisible();
    await expect(main.getByRole("heading", { name: "Übungen", level: 1 })).toHaveClass("sr-only");
    await expect(main.getByRole("navigation", { name: "Trainingsnavigation" })).toHaveCount(0);
    await expect(main.getByRole("link", { name: "Zur Alo-Startseite" })).toHaveCount(0);
    await expect(main.getByText("Such dir eine Bewegung aus und leg los.")).toHaveCount(0);
    // The search is the first visible content rather than being pushed down by a page header.
    const topGap = await search.evaluate(
      (input) =>
        input.getBoundingClientRect().top - input.closest("main")!.getBoundingClientRect().top,
    );
    expect(topGap).toBeLessThan(48);
    const next = main.getByRole("link", { name: /Weiter mit/ });
    await expect(next).toContainText("Push-Ups");
    await expect(next).toContainText("Zuletzt heute");
    const cards = main.locator(".alo-exercise-card");
    await expect(cards).toHaveCount(5);
    await expect(cards.filter({ hasText: "Plank" })).toContainText("2:20 min");
    await expect(cards.filter({ hasText: "Sit-Ups" })).toContainText("Noch kein Bestwert");
    expect(await problems(page)).toEqual([]);
    // Every figure stands whole on its own surface, every name in one line.
    const cut = await main.locator(".alo-exercise-stage").evaluateAll((stages) =>
      stages.flatMap((stage) => {
        const box = stage.getBoundingClientRect();
        const figure = stage.querySelector(".alo-figure")?.getBoundingClientRect();
        const whole =
          !!figure && figure.top >= box.top && figure.bottom <= box.bottom && figure.width > 40;
        return whole ? [] : [stage.parentElement?.textContent ?? ""];
      }),
    );
    expect(cut).toEqual([]);
    if (shots) await page.screenshot({ path: `${shots}/ex-${width}.png`, fullPage: true });

    await main.getByRole("link", { name: /Handstand/ }).click();
    await expect(page).toHaveURL(/\/calisthenics\?path=handstand/);
    await expect(page.getByRole("button", { name: /^Handstand/, pressed: true })).toBeVisible();
  });

test("a star marks a favourite on the card, and the search finds skills too", async ({
  member: page,
}) => {
  (await fillAccount(page)).postfach_items = [];
  await open(page, "/exercises");
  const only = page.getByRole("button", { name: "Nur Favoriten" });
  await only.click();
  await expect(page.getByText("Noch keine Favoriten markiert.")).toBeVisible();
  await only.click();
  await page.getByRole("button", { name: "Squats als Favorit" }).click();
  await only.click();
  await expect(page.locator(".alo-exercise-card")).toHaveCount(1);
  await expect(page.getByRole("status").filter({ hasText: "1 Treffer" })).toBeVisible();
  await page.getByRole("button", { name: "Filter zurücksetzen" }).click();
  await expect(page.locator(".alo-exercise-card")).toHaveCount(5);
  await page.getByRole("searchbox", { name: "Übungen durchsuchen" }).fill("handstand");
  await expect(page.getByRole("link", { name: /Wall Handstand/ })).toHaveAttribute(
    "href",
    /path=handstand/,
  );
  await open(page, "/exercises");
  await expect(page.getByRole("button", { name: "Squats als Favorit" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("figures show the movement twice and rest, and stand still with less movement", async ({
  member: page,
}) => {
  (await fillAccount(page)).postfach_items = [];
  const body = page.locator(".alo-exercise-next .alo-figure polyline").first();
  const drawn = () =>
    body.evaluate((line: SVGPolylineElement) => {
      const { x, y } = line.animatedPoints.getItem(0);
      return `${Math.round(x)},${Math.round(y)}`;
    });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page, "/exercises");
  const rest = "33,40";
  await expect.poll(drawn, { intervals: [50] }).not.toBe(rest);
  await expect.poll(drawn, { timeout: 10_000 }).toBe(rest);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "/exercises");
  for (let look = 0; look < 5; look++) {
    expect(await drawn()).toBe(rest);
    await page.waitForTimeout(150);
  }
});

test("the training has one line above it that leads back", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, "/workout/pushup");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Liegestütze/);
  expect(await problems(page)).toEqual([]);
  await page.getByRole("button", { name: "Details anzeigen" }).click();
  await expect(page.locator(".alo-training-stats")).toContainText("42");
  expect(await problems(page)).toEqual([]);
  // Back, home, name and view share the narrow line; the name still stands in one piece.
  await expect(page.getByRole("link", { name: "Zur Alo-Startseite" })).toBeVisible();
  const broken = await page.locator(".alo-focus-name").evaluate((name) => {
    const text = document.createRange();
    text.selectNodeContents(name.firstChild!);
    return text.getClientRects().length > 1 || name.scrollWidth > name.clientWidth;
  });
  expect(broken).toBe(false);
  if (shots) await page.screenshot({ path: `${shots}/head-320.png` });
  await page.getByRole("link", { name: "Zurück zu den Übungen" }).click();
  await expect(page).toHaveURL(/\/exercises$/);
});
