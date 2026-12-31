import type { Page } from "@playwright/test";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};

for (const scheme of ["light", "dark"] as const) {
  test(`the dashboard has its own version for each part of the day, ${scheme}`, async ({
    member: page,
  }) => {
    (await fillAccount(page)).postfach_items = [];
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 320, height: 760 });
    await open(page, "/dashboard");
    const spaces = page.getByRole("group", { name: "Space auswählen" });
    await expect(spaces.getByRole("button", { name: "Alltag" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await spaces.getByRole("button", { name: "Schule" }).click();
    await expect(page.getByText("Stundenplan und Aufgaben zuerst")).toBeVisible();
    await expect(page.getByRole("link", { name: "Mira fragen" })).toBeVisible();
    expect(await problems(page)).toEqual([]);
    await shot(page, `space-school-${scheme}`);
    await page.reload();
    await expect(page.getByText("Stundenplan und Aufgaben zuerst")).toBeVisible();

    await spaces.getByRole("button", { name: "Zeiten" }).click();
    const tool = page.getByRole("dialog", { name: "Spaces" });
    await tool.getByRole("switch", { name: /Nach Uhrzeit/ }).click();
    await tool.getByText("Gaming", { exact: true }).last().click();
    const hour = tool.getByRole("spinbutton", { name: "Gaming, Stunde" });
    await hour.focus();
    await page.keyboard.press("ArrowUp");
    await expect(tool.getByText("19:00")).toBeVisible();
    expect(await problems(page)).toEqual([]);
    await shot(page, `space-times-${scheme}`);
    await tool.getByRole("button", { name: "Alltag" }).click();
    await expect(tool.getByRole("switch", { name: /Nach Uhrzeit/ })).not.toBeChecked();
  });

  test(`the island shows what goes on and opens the control centre, ${scheme}`, async ({
    member: page,
  }) => {
    (await fillAccount(page)).postfach_items = [];
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 320, height: 760 });
    await open(page, "/tools?tool=race");
    await expect(page.locator(".alo-island")).toHaveCount(0);
    const race = page.getByRole("dialog", { name: "Lauf und Kraft" });
    await race.getByRole("button", { name: /Start/ }).click();
    await race.getByRole("button", { name: "Schließen" }).click();
    const island = page.locator(".alo-island button");
    await expect(island).toContainText("Lauf und Kraft");
    // In words for a moment, then only the sign and the time are left at the edge.
    await expect(island).toHaveAttribute("data-wide", "true");
    await expect(island.getByText("Ohne Geräte, Teil 1 von 16").first()).toBeVisible();
    await expect.poll(async () => (await island.boundingBox())!.width).toBeGreaterThan(150);
    expect((await island.boundingBox())!.x).toBeGreaterThan(0);
    await shot(page, `island-words-${scheme}`);
    await expect(island).not.toHaveAttribute("data-wide");
    await expect(island.locator("time")).toHaveText(/0:\d\d/);
    expect(await problems(page)).toEqual([]);
    await shot(page, `island-tools-${scheme}`);
    await island.click();
    const panel = page.getByRole("dialog", { name: "Läuft gerade" });
    await expect(panel).toContainText("Teil 1 von 16");
    expect(await problems(page)).toEqual([]);
    await shot(page, `island-panel-${scheme}`);
    await panel.getByRole("button", { name: /Lauf und Kraft/ }).click();
    await expect(race).toBeVisible();
    await race.getByRole("button", { name: "Schließen" }).click();
    await expect(race).toHaveCount(0);
    await expect(island).not.toHaveAttribute("data-wide");
    await page.waitForTimeout(400);

    const box = (await island.boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 200, { steps: 8 });
    await page.mouse.up();
    await expect(panel).toHaveCount(0);
    await expect
      .poll(async () => Math.abs((await island.boundingBox())!.y - box.y - 200))
      .toBeLessThan(4);
    const low = (await island.boundingBox())!;
    await island.press("ArrowUp");
    await expect.poll(async () => (await island.boundingBox())!.y).toBeLessThan(low.y - 10);

    const now = (await island.boundingBox())!;
    await page.mouse.move(now.x + now.width / 2, now.y + now.height / 2);
    await page.mouse.down();
    const centre = page.getByRole("dialog", { name: "Kontrollzentrum" });
    await expect(centre).toBeVisible();
    await page.mouse.up();
    await expect(centre).toContainText("Teil 1 von 16");
    expect(await problems(page)).toEqual([]);
    await shot(page, `control-${scheme}`);
    await centre.getByRole("button", { name: "Hell", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme-mode", "light");
    await page.keyboard.press("Escape");
    await expect(centre).toHaveCount(0);
    await island.press("Shift+F10");
    await expect(centre).toBeVisible();
  });

  test(`the universe leads to apps and friends, ${scheme}`, async ({ member: page }) => {
    (await fillAccount(page)).postfach_items = [];
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 320, height: 760 });
    await open(page, "/tools?tool=universe");
    const tool = page.getByRole("dialog", { name: "Alo Universum" });
    const planets = tool.getByRole("group", { name: "Planeten" });
    await expect(planets.locator("[data-friend]").first()).toBeAttached();
    await shot(page, `universe-${scheme}`);
    await planets.getByRole("button", { name: "Health" }).focus();
    await page.keyboard.press("Enter");
    await expect(tool.getByRole("heading", { name: "Health" })).toBeVisible();
    await page.waitForTimeout(700);
    expect(await problems(page)).toEqual([]);
    await shot(page, `universe-health-${scheme}`);
    await tool.getByRole("button", { name: "Health öffnen" }).click();
    await expect(page).toHaveURL(/\/health/);
  });
}

test("a friend's planet leads straight to the chat with this person", async ({ member: page }) => {
  const dm = "10000000-0000-4000-8000-000000000001";
  (await fillAccount(page)).postfach_items = [];
  const asked: unknown[] = [];
  await page.route("**/rest/v1/rpc/get_or_create_dm", (route) => {
    if (route.request().method() !== "OPTIONS") asked.push(route.request().postDataJSON());
    return route.fulfill({
      json: dm,
      headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
    });
  });
  await open(page, "/tools?tool=universe");
  const tool = page.getByRole("dialog", { name: "Alo Universum" });
  await tool.locator("[data-friend]").first().focus();
  await page.keyboard.press("Enter");
  expect(asked).toEqual([]);
  await tool.getByRole("button", { name: /schreiben$/ }).click();
  await expect(page).toHaveURL(new RegExp(`/chat\\?dm=${dm}`));
  expect(asked).toHaveLength(1);
});

// Pages that fill the height on their own keep their lower edge above the dock.
for (const path of ["/ai", "/chat", "/areas", "/training", "/profile", "/dashboard"])
  test(`the island takes no room from ${path}`, async ({ member: page }) => {
    (await fillAccount(page)).postfach_items = [];
    await page.setViewportSize({ width: 390, height: 780 });
    const race = page.getByRole("dialog", { name: "Lauf und Kraft" });
    const title = async () => (await page.locator("h1:visible").first().boundingBox())?.y;
    await open(page, path);
    await page.waitForTimeout(500);
    const before = await title();
    await open(page, "/tools?tool=race");
    await race.getByRole("button", { name: /Start/ }).click();
    await open(page, path);
    const island = page.locator(".alo-island button");
    await expect(island).toBeVisible();
    await expect.poll(title).toBe(before);
    await expect(island).not.toHaveAttribute("data-wide");
    await expect.poll(async () => (await island.boundingBox())!.width).toBeLessThan(60);
    const dock = (await page.locator(".alo-shell-dock").boundingBox())!;
    expect(dock.y + dock.height).toBeLessThanOrEqual(781);
    const field = page.locator("main textarea:visible").first();
    if (["/ai", "/chat"].includes(path) && (await field.count())) {
      const box = (await field.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(dock.y + 1);
    }
    expect(await problems(page)).toEqual([]);
    await shot(page, `island-${path.slice(1)}`);
  });

test("the island and the spaces fit a computer", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  await page.setViewportSize({ width: 1280, height: 860 });
  await open(page, "/tools?tool=race");
  const race = page.getByRole("dialog", { name: "Lauf und Kraft" });
  await race.getByRole("button", { name: /Start/ }).click();
  await open(page, "/dashboard");
  await page
    .getByRole("group", { name: "Space auswählen" })
    .getByRole("button", { name: "Gym" })
    .click();
  await expect(page.locator(".alo-island button")).toBeVisible();
  expect(await problems(page)).toEqual([]);
  await shot(page, "space-wide");
});

test("the universe uses the width of a computer", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  await page.setViewportSize({ width: 1280, height: 860 });
  await open(page, "/tools?tool=universe");
  const universe = page.locator(".universe");
  await expect(universe.locator("[data-friend]").first()).toBeAttached();
  expect((await universe.boundingBox())!.width).toBeGreaterThan(600);
  await shot(page, "universe-wide");
});

for (const scheme of ["light", "dark"] as const)
  test(`a break and the focus time are handled on the island, ${scheme}`, async ({
    member: page,
  }) => {
    (await fillAccount(page)).postfach_items = [];
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 780 });
    await open(page, "/training");
    const start = (minutes: number) =>
      page.evaluate(async (minutes) => {
        // Vite serves the very modules the page uses.
        const from = (path: string) => import(/* @vite-ignore */ path);
        const store = await from("/src/lib/local-store.ts");
        const { getAloOwner } = await from("/src/lib/alo-store.ts");
        const workout = await from("/src/lib/workout-session.ts");
        const focus = await from("/src/lib/focus-mode.ts");
        const owner = getAloOwner();
        store.writeLocal("focus", { ...focus.startFocus(), endsAt: Date.now() + minutes * 60_000 });
        const plan = { sets: 4, reps: 10, restSeconds: 60, title: null };
        const session = workout.finishWorkoutSet(
          workout.startWorkoutSet(workout.createWorkoutSession(plan)),
        );
        workout.writeWorkoutSession(
          localStorage,
          workout.workoutSessionStorageKey(owner, "pushup"),
          session,
        );
        workout.markWorkoutNow(owner, "pushup");
        dispatchEvent(new Event("alo-island-changed"));
      }, minutes);
    await start(20);
    const island = page.locator(".alo-island-tab");
    await expect(island).toContainText("1 weitere");
    await expect(island).not.toHaveAttribute("data-wide");
    await island.click();
    const panel = page.getByRole("dialog", { name: "Läuft gerade" });
    await expect(panel).toContainText("Satz 2 von 4, Pause");
    expect(await problems(page)).toEqual([]);
    await shot(page, `island-two-${scheme}`);
    await panel.getByRole("button", { name: "30 Sekunden mehr Pause" }).click();
    await expect(panel.locator("[data-kind=workout] time")).toHaveText(/1:[12]\d/);
    await panel.getByRole("button", { name: "Fokus beenden" }).click();
    await expect(panel).not.toContainText("Zeit zum Konzentrieren");
    await page.getByRole("button", { name: "Rückgängig" }).click();
    await expect(island).toContainText("1 weitere");

    // At the end of the time it says so by itself.
    await start(0.05);
    await expect(island).toContainText("Fokuszeit ist um", { timeout: 9_000 });
    await expect(island).toHaveAttribute("data-wide", "true");
    await shot(page, `island-over-${scheme}`);
  });
