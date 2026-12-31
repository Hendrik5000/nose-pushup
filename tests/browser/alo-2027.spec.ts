import type { Page } from "@playwright/test";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const me = "00000000-0000-4000-8000-000000000001";
const moving = (page: Page) => page.emulateMedia({ reducedMotion: "no-preference" });

/** Remembers every vibration, as a device that supports it would feel it. */
const feel = (page: Page) =>
  page.addInitScript(() => {
    const felt: unknown[] = [];
    Object.assign(window, { felt });
    Object.defineProperty(navigator, "vibrate", {
      // 0 only stops a vibration that is still running.
      value: (pattern: unknown) => pattern === 0 || felt.push(pattern) > 0,
    });
  });
const felt = (page: Page) =>
  page.evaluate(() => (window as unknown as { felt: unknown[] }).felt.length);

/** Where everything in a container lies, without the transforms that only paint. */
const places = (page: Page, selector: string) =>
  page
    .locator(selector)
    .evaluateAll((all) =>
      all.map((one) => [
        (one as HTMLElement).offsetLeft,
        (one as HTMLElement).offsetTop,
        (one as HTMLElement).offsetWidth,
        (one as HTMLElement).offsetHeight,
      ]),
    );

const scaleOf = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((one) => Number(getComputedStyle(one).scale.replace("none", "1")));

test("buttons and cards give way under the finger without moving their neighbours", async ({
  member: page,
}) => {
  await moving(page);
  await open(page, "/settings/alo-lokal");
  await page.locator("button.settings-fold").filter({ hasText: "Bewegung" }).click();
  await expect(page.locator('[aria-label="Bewegung"] button').first()).toBeVisible();
  // The window comes in with a movement of its own, which has to be over before anything is measured.
  await page
    .locator(".settings-window")
    .evaluate((window) => Promise.all(window.getAnimations().map((one) => one.finished)));
  const all = "main button, main a, .settings-window button";
  const still = await places(page, all);
  for (const [selector, least] of [
    ['[aria-label="Bewegung"] button', 0.95],
    ["main a[class]", 0.97],
  ] as const) {
    if (selector.startsWith("main")) await page.keyboard.press("Escape");
    const target = page.locator(selector).first();
    // Wait for the actual target to be stable and receive pointer events; a disappearing
    // settings-window overlay or an in-flight layout can intercept raw coordinates.
    await target.hover();
    await expect.poll(() => target.evaluate((element) => element.matches(":hover"))).toBe(true);
    await page.mouse.down();
    await expect.poll(() => scaleOf(page, selector)).toBeLessThan(0.99);
    expect(await scaleOf(page, selector)).toBeGreaterThan(least);
    expect(await places(page, all)).toEqual(
      selector.startsWith("main") ? still.slice(0, await page.locator(all).count()) : still,
    );
    await page.mouse.move(2, 2);
    await page.mouse.up();
    await expect.poll(() => scaleOf(page, selector)).toBe(1);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator("button.settings-fold").filter({ hasText: "Bewegung" }).click();
  await page.locator('[aria-label="Bewegung"] button').first().hover();
  await page.mouse.down();
  expect(await scaleOf(page, '[aria-label="Bewegung"] button')).toBe(1);
  await page.mouse.up();
});

test("the dock reacts softly and keeps its layout", async ({ member: page }) => {
  await moving(page);
  await open(page, "/health");
  const parts = ".alo-shell-dock > :not(.alo-dock-glider)";
  const dock = page.getByRole("navigation", { name: "Alo-Dock" });
  await expect(dock).toBeVisible();
  const before = await places(page, parts);
  const outer = await dock.boundingBox();
  const target = dock.getByRole("link", { name: "Nexus", exact: true });
  await target.hover();
  await page.mouse.down();
  await expect
    .poll(() =>
      target
        .locator("svg, img")
        .first()
        .evaluate((one) => new DOMMatrix(getComputedStyle(one).transform).a),
    )
    .toBeLessThan(0.95);
  expect(await places(page, parts)).toEqual(before);
  await page.mouse.up();
  await expect(target).toHaveAttribute("aria-current", /.+/);
  expect(await places(page, parts)).toEqual(before);
  expect(await dock.boundingBox()).toEqual(outer);
});

test("the dock stays at its place while Nexus is still loading", async ({ member: page }) => {
  await page.route(/routes\/_authenticated\/chat\.tsx/, async (route) => {
    await new Promise((done) => setTimeout(done, 1500));
    await route.fallback();
  });
  await open(page, "/health");
  const dock = page.getByRole("navigation", { name: "Alo-Dock" });
  await dock.evaluate((element) => {
    const seen = ((window as unknown as { tops: number[] }).tops = [] as number[]);
    const look = () => {
      const top = Math.round(
        (element.isConnected ? element : dockNow()).getBoundingClientRect().top,
      );
      if (seen.at(-1) !== top) seen.push(top);
      requestAnimationFrame(look);
    };
    const dockNow = () => document.querySelector(".alo-shell-dock") ?? element;
    look();
  });
  await dock.getByRole("link", { name: "Nexus", exact: true }).click();
  await expect(page.locator(".app-chat-shell")).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(() => (window as unknown as { tops: number[] }).tops)).toHaveLength(1);
});

test("a dock folder opens from its icon and closes without a flash", async ({ member: page }) => {
  await moving(page);
  await feel(page);
  await open(page, "/health");
  const saved = () =>
    page.evaluate(() => Object.keys(localStorage).find((key) => key.includes("alo-shell-dock-v2")));
  await expect.poll(saved).toBeTruthy();
  await page.evaluate(
    (key) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          defaultVersion: 1,
          pins: ["folder:sport", "health"],
          folders: [{ id: "folder:sport", label: "Sport", apps: ["health", "training"] }],
        }),
      ),
    (await saved())!,
  );
  await open(page, "/health");
  const icon = page.getByRole("button", { name: "Sport öffnen" });
  const box = (await icon.boundingBox())!;
  await icon.click();
  const dialog = page.getByRole("dialog", { name: "Sport" });
  await expect(dialog).toBeVisible();
  expect(await felt(page)).toBe(1);
  const origin = await dialog.evaluate((one: HTMLElement) => {
    const [x, y] = getComputedStyle(one).transformOrigin.split(" ").map(parseFloat);
    return [one.offsetLeft + x, one.offsetTop + y];
  });
  expect(Math.abs(origin[0] - box.x - box.width / 2)).toBeLessThan(2);
  expect(Math.abs(origin[1] - box.y - box.height / 2)).toBeLessThan(2);
  await dialog.evaluate((one) => Promise.all(one.getAnimations().map((run) => run.finished)));
  const seen = await closing(page, "dialog.alo-folder-dialog", () =>
    dialog.getByRole("button", { name: "Ordner schließen" }).click(),
  );
  expect(rises(seen)).toBe(false);
  await expect(dialog).toBeHidden();
});

/** The opacity of an element in every frame while it closes; 0 once it is gone. */
async function closing(page: Page, selector: string, close: () => Promise<unknown>) {
  await page.evaluate((selector) => {
    const seen: number[] = [];
    Object.assign(window, { seen });
    const look = () => {
      const one = document.querySelector(selector);
      seen.push(one?.checkVisibility() ? Number(getComputedStyle(one).opacity) : 0);
      if (seen.length < 60) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }, selector);
  await close();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { seen: number[] }).seen.length))
    .toBe(60);
  return page.evaluate(() => (window as unknown as { seen: number[] }).seen);
}
/** A flicker is an element that comes back after it began to go. */
const rises = (seen: number[]) =>
  seen.some((value, index) => index > 0 && value > seen[index - 1] + 0.02);

test("a dialog opens, closes and can be cancelled without flicker", async ({ member: page }) => {
  await moving(page);
  await open(page, "/areas");
  const link = page.getByRole("link", { name: "App-Bibliothek", exact: true }).first();
  const dialog = page.getByRole("dialog", { name: "Schnellaktionen" });
  for (const close of [
    () => page.keyboard.press("Escape"),
    () => dialog.getByRole("button", { name: /Schließen|Close/ }).click(),
    () => page.mouse.click(4, 4),
  ]) {
    await link.press("Shift+F10");
    await expect(dialog).toBeVisible();
    await dialog.evaluate((one) => Promise.all(one.getAnimations().map((run) => run.finished)));
    const seen = await closing(page, '[role="dialog"]', close);
    expect(rises(seen), JSON.stringify(seen)).toBe(false);
    expect(seen.at(-1)).toBe(0);
    await expect(link).toBeFocused();
  }
});

test("the day's goal is celebrated once and the notice leaves controls free", async ({
  member: page,
}) => {
  await feel(page);
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  tables.profiles.find((row) => row.id === me)!.daily_goal = 5;
  tables.workouts = [];
  const notice = page.locator("[data-sonner-toast]").filter({ hasText: "Tagesziel erreicht!" });
  await open(page, "/dashboard");
  await expect(page.getByText("0 / 5", { exact: true })).toBeVisible();
  await expect(notice).toHaveCount(0);
  tables.workouts = [
    {
      id: "00000000-0000-4000-8000-0000000000e1",
      user_id: me,
      exercise_id: "pushup",
      count: 6,
      duration_ms: 20_000,
      created_at: new Date().toISOString(),
    },
  ];
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 780 });
    if (width === 320)
      await page.evaluate(() => {
        for (const key of Object.keys(localStorage))
          if (key.startsWith("alo-goal:pushups"))
            localStorage.setItem(key, localStorage.getItem(key)!.replace("done", "open"));
      });
    await page.reload();
    await expect(notice).toBeVisible();
    expect(await felt(page)).toBe(1);
    await notice.evaluate((one) => Promise.all(one.getAnimations().map((run) => run.finished)));
    const covered = await notice.evaluate((one) => {
      const box = one.getBoundingClientRect();
      return [...document.querySelectorAll("header a, header button, .alo-shell-dock a")]
        .filter((other) => other.checkVisibility() && !one.contains(other))
        .filter((other) => {
          const place = other.getBoundingClientRect();
          return (
            place.left < box.right &&
            place.right > box.left &&
            place.top < box.bottom &&
            place.bottom > box.top
          );
        })
        .map((other) => other.outerHTML.slice(0, 120));
    });
    expect(covered, `${width}`).toEqual([]);
  }
  await page.reload();
  await expect(page.getByText("6 / 5 (Tagesziel erreicht)")).toBeVisible();
  await expect(notice).toHaveCount(0);
  expect(await felt(page)).toBe(0);
});

test("vibration can be switched off", async ({ member: page }) => {
  await feel(page);
  await page.addInitScript(() => localStorage.setItem("np-haptics", "0"));
  await open(page, "/areas");
  await page.getByRole("link", { name: "App-Bibliothek", exact: true }).first().press("Shift+F10");
  await expect(page.getByRole("dialog", { name: "Schnellaktionen" })).toBeVisible();
  expect(await felt(page)).toBe(0);
});

for (const width of [320, 390, 1280])
  test(`widgets keep their content in every size at ${width} px and work in place`, async ({
    member: page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const tables = await fillAccount(page);
    tables.postfach_items = [];
    await page.addInitScript(
      ({ me }) => {
        const key = `np-dashboard-layout-v3:${encodeURIComponent(`home:${me}`)}`;
        if (localStorage.getItem(key)) return;
        const ids = "dayStats weeklyVolume battleStats timetable tasks week suggestions news games";
        const layout = `${ids} nexus`.split(" ").map((id) => ({ id, size: "sm" }));
        localStorage.setItem(key, JSON.stringify(layout));
      },
      { me },
    );
    await open(page, "/dashboard");
    await page.waitForLoadState("networkidle");
    const grid = page.locator(".dashboard-widget-grid");
    for (const size of ["sm", "md", "lg"]) {
      await expect(grid.locator(`> [data-widget-size="${size}"]`)).toHaveCount(10);
      const cut = await grid.evaluate((all) =>
        [...all.children].flatMap((slot) => {
          const card = slot.querySelector<HTMLElement>("[data-widget-body] > *");
          if (!card) return [`${(slot as HTMLElement).dataset.widgetId}: leer`];
          const wide = card.scrollWidth > card.clientWidth + 1;
          const high = card.scrollHeight > card.clientHeight + 1;
          const out = slot.getBoundingClientRect().right > innerWidth + 1;
          return wide || high || out ? [`${(slot as HTMLElement).dataset.widgetId}`] : [];
        }),
      );
      expect(cut, size).toEqual([]);
      if (size === "lg") break;
      await page.getByRole("button", { name: "Übersicht anpassen" }).click();
      for (const button of await page.getByRole("button", { name: /Größe ändern/ }).all())
        await button.click();
      await page.getByRole("button", { name: "Fertig", exact: true }).click();
    }
    const tasks = grid.locator('[data-widget-id="tasks"]');
    await tasks.getByRole("textbox").first().fill("Wasser kaufen");
    await tasks.getByRole("textbox").first().press("Enter");
    const done = tasks
      .getByRole("checkbox", { name: /Wasser kaufen.*als erledigt markieren/ })
      .first();
    await done.click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(tasks.getByText(/1 erledigt/).first()).toBeVisible();
  });

test("Mira opens over apps without a dock and hands the focus back", async ({ member: page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await open(page, "/marketplace");
  const button = page.getByRole("button", { name: "Mira", exact: true });
  await button.click();
  await expect(page.getByRole("dialog", { name: "Mira", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(button).toBeFocused();
  await expect(page).toHaveURL(/\/marketplace/);
  expect(await problems(page)).toEqual([]);
  await open(page, "/sports");
  await expect(button).toBeInViewport({ ratio: 1 });
});

test("a friend's profile shows what they shared, and only that", async ({ member: page }) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  const id = String(tables.profiles.find((row) => row.display_name === "Emre")!.id);
  const chat = "00000000-0000-4000-8000-0000000000d1";
  const day = new Date().toLocaleDateString("sv");
  tables.daily_stats = [
    { user_id: id, day, sessions: 2, total_reps: 70 },
    { user_id: me, day, sessions: 9, total_reps: 999 },
  ];
  const message = (user_id: string, content: string, minute: number) => ({
    id: `00000000-0000-4000-8000-0000000000f${minute}`,
    user_id,
    room_id: null,
    conversation_id: chat,
    content,
    created_at: new Date(Date.now() - minute * 60_000).toISOString(),
  });
  tables.messages = [
    message(me, "Meine Alo-Interessen · Yoga", 1),
    message(id, "Meine Alo-Interessen · Laufen, Wandern", 2),
  ];
  await page.route("**/rest/v1/rpc/get_my_dms", (route) =>
    route.fulfill({
      json: [{ conversation_id: chat, other_id: id, other_name: "Freund", is_friend: true }],
      headers: { "access-control-allow-origin": "*" },
    }),
  );
  await open(page, "/settings/community");
  const row = page
    .locator(".social-contact")
    .filter({ has: page.getByText("Freundesprofil") })
    .first();
  await expect(row.getByText("Emre", { exact: true })).toBeVisible();
  const activityRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith("/daily_stats"))
      activityRequests.push(request.url());
  });
  await row.getByText("Freundesprofil").click();
  await expect(row.getByText(/ausdrückliche Freigabe/)).toBeVisible();
  await expect(row.getByText("Laufen, Wandern")).toBeVisible();
  await expect(row.getByText(/Yoga|999|70 Wiederholungen/)).toHaveCount(0);
  expect(activityRequests).toEqual([]);

  await open(page, "/leaderboard");
  const ownRequests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith("/daily_stats"))
      ownRequests.push(url.searchParams.get("user_id") ?? "");
  });
  await page.getByRole("button", { name: "Freunde", exact: true }).click();
  await page.getByRole("button", { name: "Training nach Zeitraum" }).click();
  const panel = page.getByRole("region", { name: "Eigenes Training nach Zeitraum" });
  await expect(panel.getByText("999", { exact: true })).toBeVisible();
  await expect(panel.getByText(/70|Emre/)).toHaveCount(0);
  expect(ownRequests.length).toBeGreaterThan(0);
  expect(ownRequests.every((filter) => filter === `eq.${me}`)).toBe(true);
});

for (const game of ["kupferkern", "neonhain-city-drive"])
  test(`the game menu has the same order in ${game}`, async ({ member: page }) => {
    await page.route("**/_serverFn/**", (route) =>
      (route.request().postData() ?? "").includes(game)
        ? route.fulfill({
            json: {
              result: "<!doctype html><html><body><h1>Spiel</h1></body></html>",
              context: {},
            },
          })
        : route.fallback(),
    );
    await page.goto(`/games?game=${game}`);
    await expect(page.locator("iframe.alo-game-frame")).toBeVisible();
    await page.getByRole("button", { name: /Neonhain-Menü|Seitenmenü öffnen/ }).click();
    const menu = page.locator(".alo-game-menu");
    await expect(menu.getByText(/^Steuerung · /)).toBeVisible();
    await expect(menu.getByText(/^Spielton |hat keinen Ton/)).toBeVisible();
    await expect(menu.getByRole("button", { name: /Vollbildmodus/ })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Zur Alo-Startseite" })).toBeVisible();
    await menu.getByRole("button", { name: "Mira fragen" }).click();
    await expect(page.getByRole("dialog", { name: "Mira", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("iframe.alo-game-frame")).toBeVisible();
    await page.getByRole("button", { name: /Neonhain-Menü|Seitenmenü öffnen/ }).click();
    await menu.getByRole("link", { name: "Zur Spieleübersicht" }).click();
    await expect(page.getByRole("heading", { name: "Spiele", exact: true })).toBeVisible();
  });

test("a chat menu grows from the row it belongs to", async ({ member: page }) => {
  await moving(page);
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  await open(page, "/chat");
  const row = page.getByRole("button", { name: /^Runden zählen/ });
  await row.click({ button: "right" });
  const menu = page.locator(".nx-context");
  await expect(menu).toBeVisible();
  const origin = await menu.evaluate((one) => getComputedStyle(one).transformOrigin);
  const box = (await menu.boundingBox())!;
  const [x, y] = origin.split(" ").map(parseFloat);
  // At one of its edges, not in the middle: that is where the finger was.
  expect(Math.min(x, box.width - x) < 24 || Math.min(y, box.height - y) < 24).toBe(true);
});

test("what is loading keeps the place and shape of what comes", async ({ member: page }) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/rest/v1/**", async (route) => {
    await gate;
    await route.fallback();
  });
  for (const [path, shape] of [
    ["/leaderboard", "rows"],
    ["/clubs", "cards"],
  ]) {
    await page.goto(path);
    const shapes = page.locator(`main .alo-load-shapes[data-shape="${shape}"]`).first();
    await expect(shapes).toBeVisible();
    await expect(page.locator("main .alo-load-place [role=status]").first()).toHaveText(/geladen/);
    const place = (await shapes.boundingBox())!;
    expect(place.height, path).toBeGreaterThan(100);
    expect(place.width, path).toBeGreaterThan(250);
  }
  release();
  await expect(page.locator(".alo-load-shapes")).toHaveCount(0);
});
