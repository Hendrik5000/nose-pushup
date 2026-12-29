import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const dock = (page: Page) => page.getByRole("navigation", { name: "Alo-Dock" });
const tabs = (page: Page) => page.locator("nav.alo-context-tabbar");

test("signed-out visitors land on the login page", async ({ guest: page }) => {
  await page.goto("/training");
  await expect(page).toHaveURL(/\/auth/);
  await expect(dock(page)).toHaveCount(0);
});

test("section tabs switch pages while the dock stays", async ({ member: page }) => {
  await page.goto("/training");
  await expect(dock(page)).toBeVisible();
  await tabs(page).getByRole("link", { name: "Programme" }).click();
  await expect(page).toHaveURL(/\/programs$/);
  await expect(dock(page)).toBeVisible();
  await expect(tabs(page).locator('[aria-current="page"]')).toHaveText("Programme");
});

test("health shows one set of tabs and switches its sections", async ({ member: page }) => {
  await page.goto("/health");
  await expect(tabs(page).locator('[aria-current="page"]')).toHaveText("Heute");
  await expect(page.locator(".health-category-nav:visible")).toHaveCount(0);
  for (const [name, panel] of [
    ["Schlaf", "schlaf"],
    ["Quellen", "quellen"],
    ["Heute", "heute"],
  ]) {
    await tabs(page).getByRole("link", { name }).click();
    await expect(page.locator(`#health-panel-${panel}:visible`)).toHaveCount(1);
    await expect(tabs(page).locator('[aria-current="page"]')).toHaveText(name);
  }
});

test("the dock leads from an area to the library and settings", async ({ member: page }) => {
  await page.goto("/health");
  await dock(page).getByRole("link", { name: "App-Bibliothek" }).click();
  await expect(page).toHaveURL(/\/areas$/);
  await dock(page).getByRole("link", { name: "Einstellungen" }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(dock(page).locator('[aria-current="page"]')).toHaveAttribute(
    "aria-label",
    "Einstellungen",
  );
});

for (const path of ["/workout/push-up"]) {
  test(`${path} runs without a dock`, async ({ member: page }) => {
    await page.goto(path);
    await expect(page.locator("main").first()).toBeVisible();
    await expect(dock(page)).toHaveCount(0);
  });
}

test("the dashboard is optional and can be added to the dock", async ({ member: page }) => {
  await page.goto("/areas");
  await expect(dock(page).getByRole("link", { name: "Dashboard" })).toHaveCount(0);
  await page.getByRole("button", { name: "Dock bearbeiten" }).click();
  await page.getByRole("button", { name: "Dock-Platz für Dashboard auswählen" }).press("Enter");
  await page.getByRole("button", { name: "Neonhain ersetzen" }).click();
  await page.reload();
  await dock(page).getByRole("link", { name: "Dashboard" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

for (const width of [320, 390, 1440]) {
  test(`areas fit ${width}px and end above the bars`, async ({ member: page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/training", "/health", "/postfach", "/games", "/profile"]) {
      await page.goto(path);
      await expect(dock(page)).toBeVisible();
      await expect(page.locator("main").first()).toBeVisible();
      const layout = await page.evaluate(() => {
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
        const bar =
          document.querySelector("nav.alo-context-tabbar") ??
          document.querySelector("nav.alo-shell-dock")!;
        const surface = document.querySelector(".alo-mobile-shell > .alo-module-surface")!;
        const reserved = parseFloat(getComputedStyle(surface).paddingBottom);
        return {
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          contentEnd: surface.getBoundingClientRect().bottom - reserved,
          barTop: bar.getBoundingClientRect().top,
        };
      });
      expect(layout.overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
      expect(layout.contentEnd, `${path} ends behind a bar`).toBeLessThanOrEqual(layout.barTop);
    }
  });
}

/** Answers with `content` when Alo asks for the document of a private game. */
const serveGame = (page: Page, game: string, content: string) =>
  page.route("**/_serverFn/**", (route) =>
    (route.request().postData() ?? "").includes(game)
      ? route.fulfill({ json: { result: content, context: {} } })
      : route.fallback(),
  );

test("a running game has the whole screen, one that does not load keeps the dock", async ({
  member: page,
}) => {
  await page.goto("/games?game=chess");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(dock(page)).toBeVisible();

  await serveGame(
    page,
    "chess",
    "<!doctype html><html lang='de'><body><h1>Schach</h1></body></html>",
  );
  await page.reload();
  const board = page.locator("iframe").contentFrame();
  await expect(board.getByRole("heading", { name: "Schach" })).toBeVisible();
  await expect(dock(page)).toHaveCount(0);
});

/** Stands in for the large game document and only says which screen it shows, like the real one. */
const gameDocument = `<!doctype html><html lang="de"><body><h1>Neonhain Vector</h1>
<button>Spiel starten</button><button>Pause</button><button>Ende</button><script>
const show = (screen) => parent.postMessage({ type: "alo:neonhain:screen:v1", screen }, "*");
const [start, pause, end] = document.querySelectorAll("button");
start.onclick = () => show("playing");
pause.onclick = () => show("paused");
end.onclick = () => show("ended");
show("intro");
</script></body></html>`;

test("Neonhain keeps the dock beside its menu, but never beside a drive", async ({
  member: page,
}) => {
  await serveGame(page, "neonhain-city-drive", gameDocument);
  await page.goto("/games?game=neonhain-city-drive");
  const frame = page.locator("iframe[title='Neonhain Vector']");
  const game = frame.contentFrame();
  const height = async (part: typeof frame) => Math.round((await part.boundingBox())!.height);
  await expect(game.getByRole("button", { name: "Spiel starten" })).toBeVisible();
  await expect(dock(page)).toBeVisible();
  // The menu ends where the dock begins, so none of it is covered.
  expect((await height(frame)) + (await height(dock(page)))).toBe(844);

  await game.getByRole("button", { name: "Spiel starten" }).click();
  await expect(dock(page)).toHaveCount(0);
  await expect.poll(() => height(frame)).toBe(844);
  await game.getByRole("button", { name: "Pause" }).click();
  await expect(dock(page)).toHaveCount(0);
  await game.getByRole("button", { name: "Ende" }).click();
  await dock(page).getByRole("link", { name: "Mira" }).click();
  await expect(page).toHaveURL(/\/ai$/);
});
