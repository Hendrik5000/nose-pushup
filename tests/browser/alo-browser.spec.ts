import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const long = (text: string) => `<p>${text}</p>`.repeat(30);
const PAGES: Record<string, [title: string, body: string]> = {
  "https://example.org/": [
    "Beispielseite",
    `<h1>Beispiel</h1><a href="#unten">Nach unten</a> <a href="https://example.org/zwei">Zweite Seite</a>${long("Absatz.")}<p id="unten">Ganz unten</p>`,
  ],
  "https://example.org/zwei": ["Zweite Seite", `<h1>Zwei</h1>${long("Noch ein Absatz.")}`],
};

/** Made-up websites, a search service and an answer service. Returns every address asked for. */
async function fakeWeb(page: Page) {
  const asked: string[] = [];
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  await page.route(
    /allorigins\.win|codetabs\.com|corsproxy\.io|\.jina\.ai|pollinations\.ai|wikipedia\.org\/w\/api|thum\.io/,
    (route) => {
      const url = new URL(route.request().url());
      asked.push(url.href);
      const text = (body: string) => route.fulfill({ body, headers, contentType: "text/plain" });
      if (url.hostname === "s.jina.ai")
        return text(
          "[1] Title: Beispielseite\n[1] URL Source: https://example.org/\n[1] Description: Eine Seite zum Testen.\n[2] Title: Zweite Seite\n[2] URL Source: https://example.org/zwei\n[2] Description: Noch eine.",
        );
      if (url.hostname === "text.pollinations.ai") return route.fulfill({ status: 503, headers });
      const target =
        url.hostname === "r.jina.ai"
          ? url.href.slice("https://r.jina.ai/".length)
          : (url.searchParams.get("url") ?? url.searchParams.get("quest") ?? "");
      const found = PAGES[target];
      if (!found) return route.fulfill({ status: 404, headers });
      const [title, body] = found;
      return url.hostname === "r.jina.ai"
        ? text(`Title: ${title}\n\nMarkdown Content:\n# ${title}\n\nLesbarer Text dieser Seite.`)
        : text(`<!doctype html><title>${title}</title><body>${body}</body>`);
    },
  );
  return asked;
}

const field = (page: Page) => page.getByRole("combobox", { name: "Suchen oder Adresse eingeben" });
const bar = (page: Page) => page.locator("nav.alo-context-tabbar");
const frame = (page: Page) => page.frameLocator('iframe[data-shown="true"]');
const panel = (page: Page) => page.locator(".alo-browser-panel");

async function go(page: Page, text: string) {
  await field(page).click();
  await field(page).fill(text);
  await field(page).press("Enter");
}
async function menu(page: Page, name: string) {
  await page.getByLabel("Browser-Menü").click();
  await page.locator(".alo-browser-tools-sheet").getByRole("button", { name, exact: true }).click();
}

test("an address opens once, links and back and forward work", async ({ member: page }) => {
  const asked = await fakeWeb(page);
  await page.goto("/browser");
  await expect(bar(page).getByRole("button", { name: "Zurück" })).toBeDisabled();
  await go(page, "example.org");
  await expect(frame(page).getByRole("heading", { name: "Beispiel" })).toBeVisible();
  await expect(field(page)).toHaveValue("example.org");

  // A link inside the page stays inside the page.
  await frame(page).getByRole("link", { name: "Nach unten" }).click();
  await expect(frame(page).getByText("Ganz unten")).toBeInViewport();
  await expect(page.getByText("Link direkt öffnen")).toHaveCount(0);

  await frame(page).getByRole("link", { name: "Zweite Seite" }).click();
  await expect(frame(page).getByRole("heading", { name: "Zwei" })).toBeVisible();
  await bar(page).getByRole("button", { name: "Zurück" }).click();
  await expect(frame(page).getByRole("heading", { name: "Beispiel" })).toBeVisible();
  await bar(page).getByRole("button", { name: "Vor", exact: true }).click();
  await expect(frame(page).getByRole("heading", { name: "Zwei" })).toBeVisible();
  // Every page came from each service once; going back asked nobody again.
  const reads = asked.filter((url) => url.startsWith("https://r.jina.ai/"));
  expect(reads).toEqual([
    "https://r.jina.ai/https://example.org/",
    "https://r.jina.ai/https://example.org/zwei",
  ]);
});

test("tabs can be opened, switched, closed and survive leaving the browser", async ({
  member: page,
}) => {
  await fakeWeb(page);
  await page.goto("/browser");
  await go(page, "example.org");
  await expect(frame(page).getByRole("heading", { name: "Beispiel" })).toBeVisible();
  await bar(page).getByRole("button", { name: "Tabs" }).click();
  await panel(page).getByRole("button", { name: "Neuer Tab" }).click();
  await go(page, "example.org/zwei");
  await expect(frame(page).getByRole("heading", { name: "Zwei" })).toBeVisible();

  await bar(page).getByRole("button", { name: "Tabs" }).click();
  await expect(panel(page).getByRole("heading", { name: "2 Tabs" })).toBeVisible();
  await panel(page)
    .getByRole("button", { name: /^Beispielseite/ })
    .click();
  await expect(frame(page).getByRole("heading", { name: "Beispiel" })).toBeVisible();

  await page.goto("/areas");
  await page.goto("/browser");
  await expect(frame(page).getByRole("heading", { name: "Beispiel" })).toBeVisible();
  await bar(page).getByRole("button", { name: "Tabs" }).click();
  await panel(page).getByRole("button", { name: "Tab Zweite Seite schließen" }).click();
  await expect(panel(page).getByRole("heading", { name: "1 Tab" })).toBeVisible();
  await panel(page).getByRole("button", { name: "Geschlossenen Tab wieder öffnen" }).click();
  await expect(frame(page).getByRole("heading", { name: "Zwei" })).toBeVisible();
});

test("favourites and history are kept and can be deleted", async ({ member: page }) => {
  await fakeWeb(page);
  await page.goto("/browser");
  await go(page, "example.org");
  const star = page.getByRole("button", { name: "Als Favorit speichern" });
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(star).toHaveAttribute("aria-pressed", "true");

  await menu(page, "Verlauf");
  await expect(panel(page).getByRole("heading", { name: "Heute" })).toBeVisible();
  await panel(page).getByRole("button", { name: "Verlauf löschen" }).click();
  await panel(page).getByRole("button", { name: "Löschen", exact: true }).click();
  await expect(panel(page).getByText("Noch kein Verlauf.")).toBeVisible();
  await panel(page).getByRole("button", { name: "Favoriten" }).click();
  await panel(page).getByRole("button", { name: "Beispielseite entfernen" }).click();
  await expect(panel(page).getByText("Noch keine Favoriten.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(star).toHaveAttribute("aria-pressed", "false");
});

test("typing suggests known places and the keyboard picks one", async ({ member: page }) => {
  await fakeWeb(page);
  await page.goto("/browser");
  await go(page, "example.org/zwei");
  await expect(frame(page).getByRole("heading", { name: "Zwei" })).toBeVisible();
  await go(page, "example.org");
  await expect(frame(page).getByRole("heading", { name: "Beispiel" })).toBeVisible();

  await field(page).click();
  await expect(field(page)).toHaveValue("https://example.org/");
  await field(page).fill("zwei");
  const options = page.getByRole("option");
  await expect(options).toHaveCount(1);
  await field(page).press("ArrowDown");
  await expect(options.first()).toHaveAttribute("aria-selected", "true");
  await field(page).press("Enter");
  await expect(frame(page).getByRole("heading", { name: "Zwei" })).toBeVisible();
  await field(page).click();
  await field(page).press("Escape");
  await expect(field(page)).toHaveValue("example.org");
});

test("an already visible page is remembered before its slow reader finishes", async ({
  member: page,
}) => {
  await fakeWeb(page);
  let release = () => {};
  let readerStarted = false;
  const reader = new Promise<void>((done) => (release = done));
  await page.route(/r\.jina\.ai\/https:\/\/example\.org\/zwei$/, async (route) => {
    readerStarted = true;
    await reader;
    await route.fallback();
  });
  try {
    await page.goto("/browser");
    await go(page, "example.org/zwei");
    await expect(frame(page).getByRole("heading", { name: "Zwei" })).toBeVisible();
    await expect.poll(() => readerStarted).toBe(true);
    await menu(page, "Verlauf");
    await expect(panel(page).getByRole("heading", { name: "Heute" })).toBeVisible();
    await expect(panel(page).getByText("Zweite Seite", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await go(page, "example.org");
    await expect(frame(page).getByRole("heading", { name: "Beispiel" })).toBeVisible();
    await field(page).click();
    await field(page).fill("zwei");
    const options = page.getByRole("option");
    await expect(options).toHaveCount(1);
    await expect(options.first()).toContainText("Zweite Seite");
  } finally {
    release();
  }
});

test("a search shows results and says nothing the answer service did not say", async ({
  member: page,
}) => {
  await fakeWeb(page);
  await page.goto("/browser");
  await go(page, "etwas zum testen");
  await expect(page.getByText("Eine Seite zum Testen.")).toBeVisible();
  await expect(page.getByText("Kurz beantwortet")).toHaveCount(0);
  await page.getByRole("button", { name: "Zweite Seite im Hintergrund öffnen" }).click();
  await expect(page.getByText("Eine Seite zum Testen.")).toBeVisible();
  await bar(page).getByRole("button", { name: "Tabs" }).click();
  await expect(panel(page).getByRole("heading", { name: "2 Tabs" })).toBeVisible();
});

test("private links and unreachable pages are handled honestly", async ({ member: page }) => {
  const asked = await fakeWeb(page);
  await page.goto("/browser");
  await go(page, "https://example.org/reset?token=geheim");
  await expect(page.getByRole("heading", { name: "Link direkt öffnen" })).toBeVisible();
  expect(asked.filter((url) => url.includes("geheim"))).toEqual([]);
  await go(page, "gibt-es-nicht.example");
  await expect(page.getByRole("heading", { name: "Seite nicht geladen" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Originalseite öffnen" })).toHaveAttribute(
    "href",
    "https://gibt-es-nicht.example/",
  );
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  expect(stored).not.toContain("geheim");
});

test("the browser fits narrow phones and wide screens without a second scrollbar", async ({
  member: page,
}) => {
  await fakeWeb(page);
  for (const [width, height] of [
    [320, 640],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/browser");
    await go(page, "example.org");
    await expect(frame(page).getByRole("heading", { name: "Beispiel" })).toBeVisible();
    const spare = await page.evaluate(() => [
      document.documentElement.scrollWidth - innerWidth,
      document.documentElement.scrollHeight - innerHeight,
    ]);
    expect(spare).toEqual([0, 0]);
    await expect(bar(page)).toBeVisible({ visible: width < 701 });
    await expect(page.getByRole("group", { name: "Offene Tabs" })).toBeVisible({
      visible: width > 700,
    });
  }
});

test("Mira opens beside the page and is honest when it cannot answer", async ({ member: page }) => {
  await fakeWeb(page);
  await page.goto("/browser");
  await bar(page).getByRole("button", { name: "Mira" }).click();
  await page.getByLabel("Mira-Befehl oder Frage").fill("Wie wird das Wetter?");
  await page.getByRole("button", { name: "Senden" }).click();
  await expect(page.getByText("Mira antwortet gerade nicht.", { exact: false })).toBeVisible();
  await page.getByLabel("Mira-Befehl oder Frage").fill("Öffne example.org");
  await page.getByRole("button", { name: "Senden" }).click();
  await expect(frame(page).getByRole("heading", { name: "Beispiel" })).toBeVisible();
});

test("a favourite saved while its page still loads gets the name of the page", async ({
  member: page,
}) => {
  await fakeWeb(page);
  let load = () => {};
  const loading = new Promise<void>((resolve) => (load = resolve));
  await page.route(/allorigins\.win|codetabs\.com|corsproxy\.io|r\.jina\.ai/, async (route) => {
    await loading;
    await route.fallback();
  });
  await page.goto("/browser");
  await go(page, "example.org");
  const star = page.getByRole("button", { name: "Als Favorit speichern" });
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "true");
  load();
  await expect(frame(page).getByRole("heading", { name: "Beispiel" })).toBeVisible();
  await menu(page, "Favoriten");
  await expect(panel(page).getByRole("button", { name: "Beispielseite entfernen" })).toBeVisible();
});
