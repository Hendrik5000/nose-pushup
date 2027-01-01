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
    // A flat capsule with its sign and the time.
    await expect.poll(async () => (await island.boundingBox())!.width).toBeLessThan(100);
    expect((await island.boundingBox())!.height).toBeLessThan(46);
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
    await panel.getByRole("button", { name: "+30 Sekunden" }).click();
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

for (const [width, scheme] of [
  [320, "dark"],
  [390, "light"],
] as const)
  test(`timer and stopwatch run on the island (${width}px)`, async ({ member: page }) => {
    test.slow();
    (await fillAccount(page)).postfach_items = [];
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width, height: 780 });
    await open(page, "/profile");
    await page.evaluate(() => dispatchEvent(new Event("alo-control-center")));
    const centre = page.getByRole("dialog", { name: "Kontrollzentrum" });
    await expect(centre).toContainText("Gerade läuft nichts");
    await page.waitForTimeout(500);
    expect(await problems(page)).toEqual([]);
    await shot(page, `timer-start-${width}`);
    await centre.getByRole("button", { name: "3 Min. Timer starten" }).click();
    await centre.getByRole("button", { name: "Stoppuhr starten" }).click();
    await expect(centre).toContainText("3 Minuten");
    await page.keyboard.press("Escape");
    await expect(centre).toHaveCount(0);

    const island = page.locator(".alo-island-tab");
    await expect(island).toContainText("1 weitere");
    await expect(island).not.toHaveAttribute("data-wide");
    // It hides none of the small buttons at the edge.
    const box = (await island.boundingBox())!;
    const camera = (await page
      .getByRole("button", { name: /Banner|Titelbild/ })
      .first()
      .boundingBox())!;
    expect(box.y >= camera.y + camera.height || box.y + box.height <= camera.y).toBe(true);
    await island.click();
    const panel = page.getByRole("dialog", { name: "Läuft gerade" });
    const row = panel.locator("li[data-kind=timer]");
    await row.getByRole("button", { name: "+1 Minute" }).click();
    await expect(row).toContainText("4 Minuten");
    await row.getByRole("button", { name: "Anhalten" }).click();
    await expect(row).toContainText(/Angehalten bei 3:\d\d/);
    await page.waitForTimeout(400);
    expect(await problems(page)).toEqual([]);
    await shot(page, `timer-panel-${width}`);
    await row.getByRole("button", { name: "Weiter" }).click();
    await panel.locator("li[data-kind=watch]").getByRole("button", { name: "Beenden" }).click();
    await expect(panel.locator("li[data-kind=watch]")).toHaveCount(0);

    // Kept over a reload; when it is over it rings until somebody puts it away.
    await page.evaluate(() => {
      const key = Object.keys(localStorage).find((name) => name.includes("alo-quick-times"))!;
      const times = JSON.parse(localStorage.getItem(key)!);
      times.timer.endsAt = Date.now() + 9_000;
      localStorage.setItem(key, JSON.stringify(times));
    });
    await page.reload();
    await expect(island.locator("time")).toHaveAttribute("data-soon", "true");
    await expect(island).toContainText("Timer ist um", { timeout: 15_000 });
    await expect(island).toHaveAttribute("data-wide", "true");
    await page.waitForTimeout(450);
    await shot(page, `timer-over-${width}`);
    await island.click();
    await panel.getByRole("button", { name: "Noch einmal" }).click();
    await expect(row).toContainText("4 Minuten");
    await row.getByRole("button", { name: "Beenden" }).click();
    await expect(island).toHaveCount(0);
  });

test("the island can be laid aside and makes room for reading", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  await page.setViewportSize({ width: 390, height: 780 });
  await open(page, "/dashboard");
  await page.evaluate(() => dispatchEvent(new Event("alo-control-center")));
  await page.getByRole("button", { name: "10 Min. Timer starten" }).click();
  await page.keyboard.press("Escape");
  const island = page.locator(".alo-island-tab");
  await expect(island).toHaveAttribute("data-wide", "true");
  await expect(island).not.toHaveAttribute("data-wide");
  await page.waitForTimeout(400);
  const left = async () => (await island.boundingBox())!.x;
  const whole = await left();
  const wipe = async (way: number) => {
    const box = (await island.boundingBox())!;
    const [x, y] = [Math.min(box.x + 10, 384), box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + way, y + 2, { steps: 5 });
    await page.mouse.up();
  };
  await wipe(30);
  await expect.poll(left).toBeGreaterThan(368);
  expect(await problems(page)).toEqual([]);
  await shot(page, "island-aside");
  await wipe(-30);
  await expect.poll(left).toBeCloseTo(whole, 0);
  await island.press("ArrowRight");
  await expect.poll(left).toBeGreaterThan(368);
  await island.press("ArrowLeft");
  await expect.poll(left).toBeCloseTo(whole, 0);

  await open(page, "/areas");
  await expect(island).not.toHaveAttribute("data-wide");
  await page.mouse.move(150, 400);
  await page.mouse.wheel(0, 300);
  await expect.poll(left).toBeGreaterThan(368);
  await shot(page, "island-reading");
  await page.mouse.wheel(0, -600);
  await expect.poll(left).toBeLessThan(350);
});

for (const [width, scheme] of [
  [320, "dark"],
  [390, "light"],
] as const)
  test(`the island shows today and ticks off a task (${width}px)`, async ({ member: page }) => {
    test.slow();
    (await fillAccount(page)).postfach_items = [];
    await page.clock.install({ time: new Date("2026-06-04T09:50:00") });
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width, height: 780 });
    await open(page, "/profile");
    const island = page.locator(".alo-island-tab");
    await expect(island).toHaveCount(0);
    // The quick timer's place shows how this account's own places are called.
    await page.evaluate(() => dispatchEvent(new Event("alo-control-center")));
    const centre = page.getByRole("dialog", { name: "Kontrollzentrum" });
    await centre.getByRole("button", { name: "1 Min. Timer starten" }).click();
    await page.evaluate(() => {
      const known = Object.keys(localStorage).find((name) => name.includes("alo-quick-times"))!;
      const put = (name: string, value: unknown) =>
        localStorage.setItem(known.replace("alo-quick-times", name), JSON.stringify(value));
      put("np-timetable", [
        { id: "math1", day: 3, start: "10:00", end: "10:45", title: "Mathe", room: "204" },
      ]);
      put("alo-personal-calendar-v1", [
        { id: "c1", title: "Zahnarzt", date: "2026-06-04", time: "15:30", category: "appointment" },
      ]);
      put("np-tasks", [
        {
          id: "task1",
          title: "Referat vorbereiten",
          done: false,
          createdAt: "",
          due: "2026-06-04",
        },
      ]);
      put("alo-list-shopping", [
        { id: "s1", name: "Hafermilch", done: false },
        { id: "s2", name: "Bananen", done: false },
      ]);
      put("alo-list-countdown", [{ id: "d1", title: "Sommerferien", date: "2026-07-20" }]);
      dispatchEvent(new Event("alo-island-changed"));
    });
    await centre.getByRole("button", { name: "Beenden" }).click();
    const today = centre.getByRole("region", { name: "Heute", exact: true });
    await expect(today).toContainText("Zahnarzt");
    expect(await problems(page)).toEqual([]);
    await centre.getByRole("switch", { name: "Insel immer zeigen" }).click();
    await shot(page, `day-centre-${width}`);
    await page.keyboard.press("Escape");

    // Half an hour before it begins, the lesson comes to the island by itself.
    await expect(island).toContainText("Mathe");
    await expect(island.locator("time")).toHaveText(/^(10|9):\d\d$/);
    await island.click();
    const panel = page.getByRole("dialog", { name: "Läuft gerade" });
    await expect(panel).toContainText(/10:00 bis 10:45 Uhr, Raum\s204/);
    await expect(panel).toContainText("Hafermilch, Bananen");
    await expect(panel).toContainText("Noch 46 Tage");
    await expect(panel).toContainText(/\d+\/40/);
    await page.waitForTimeout(500);
    expect(await problems(page)).toEqual([]);
    await shot(page, `day-panel-${width}`);
    await panel.getByRole("button", { name: "Referat vorbereiten erledigt" }).click();
    await expect(panel).not.toContainText("Referat vorbereiten");
    await page
      .locator("[data-sonner-toast]", { hasText: "Referat" })
      .getByRole("button", { name: "Rückgängig" })
      .click();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const key = Object.keys(localStorage).find((name) => name.includes("np-tasks"))!;
          return JSON.parse(localStorage.getItem(key)!)[0].done;
        }),
      )
      .toBe(false);

    // Without anything that goes on it only stays because that was asked for.
    await page.evaluate(() => {
      const key = Object.keys(localStorage).find((name) => name.includes("np-timetable"))!;
      localStorage.removeItem(key);
      dispatchEvent(new Event("alo-island-changed"));
    });
    await expect(island).toContainText("Dein Tag, 1 Termin, 1 Aufgabe");
    await expect(island).not.toHaveAttribute("data-wide");
    await shot(page, `day-quiet-${width}`);
  });
