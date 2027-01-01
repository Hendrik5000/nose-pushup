import { fromJSON, type SerovalJSON } from "seroval";
import { open, problems } from "./checks";
import { expect, test } from "./fixtures";
import { fillAccount } from "./filled-account";

test("Alo News is discoverable, filters actual news, links to season and never reads private activity into the feed", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  const ownId = "00000000-0000-4000-8000-000000000001";
  tables.postfach_items = [
    {
      id: "00000000-0000-4000-8000-000000000021",
      user_id: ownId,
      kind: "feature_release",
      from_user_id: null,
      ref_id: "00000000-0000-4000-8000-000000000022",
      payload: {
        title: "Alo Test-Mitteilung",
        body: "Eine offizielle Meldung aus dem Test-Postfach.",
      },
      read_at: null,
      created_at: "2026-12-31T23:25:00Z",
    },
    {
      id: "00000000-0000-4000-8000-000000000023",
      user_id: ownId,
      kind: "missed_call",
      from_user_id: "00000000-0000-4000-8000-000000000024",
      payload: { from_name: "Private Test-Person", call_kind: "audio" },
      read_at: null,
      created_at: "2026-12-31T23:26:00Z",
    },
  ];
  let postfachWrites = 0;
  page.on("request", (request) => {
    if (
      request.url().includes("/rest/v1/postfach_items") &&
      !["GET", "OPTIONS", "HEAD"].includes(request.method())
    ) {
      postfachWrites++;
    }
  });
  await page.setViewportSize({ width: 320, height: 760 });
  await open(page, "/areas");
  await page.getByRole("searchbox", { name: "Apps suchen" }).fill("Alo News");
  await page.getByRole("link", { name: /^Alo News/ }).click();
  await expect(page).toHaveURL(/\/news$/);
  await expect(page.getByRole("heading", { name: "Alo News" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Alo Test-Mitteilung" })).toBeVisible();
  await expect(page.getByText("Private Test-Person")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Saison & Alo-Events/ })).toHaveAttribute(
    "href",
    "/season",
  );
  await page.getByRole("button", { name: "Beiträge filtern" }).click();
  await page.getByRole("button", { name: "Mitteilungen", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Alo Test-Mitteilung" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Silvester in Alo" })).toHaveCount(0);

  await page.getByRole("button", { name: "Events", exact: true }).click();
  const event = page
    .locator("article")
    .filter({ has: page.getByRole("heading", { name: "Silvester in Alo" }) });
  await expect(event).toBeVisible();
  await event.locator("summary").click();
  await expect(event.getByRole("link", { name: /^Quelle: GitHub #1041/ })).toHaveAttribute(
    "href",
    "https://github.com/Hendrik5000/nose-pushup/pull/1041",
  );
  await expect(page.getByRole("heading", { name: "Alo Test-Mitteilung" })).toHaveCount(0);
  await page.getByRole("button", { name: "Alle", exact: true }).click();
  await page.getByRole("searchbox", { name: "News durchsuchen" }).fill("Favoriten");
  await expect(page.getByRole("heading", { name: "Deine Werkzeug-Favoriten" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Silvester in Alo" })).toHaveCount(0);
  await page.getByRole("searchbox", { name: "News durchsuchen" }).fill("keine-treffer");
  await expect(page.getByText("Keine passenden Beiträge.", { exact: false })).toBeVisible();
  await page.getByRole("searchbox", { name: "News durchsuchen" }).fill("");
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 760 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    expect(await problems(page)).toEqual([]);
  }
  expect(postfachWrites).toBe(0);
  expect(tables.postfach_items[0].read_at).toBeNull();
});

test("Mira News generates an article only after explicitly choosing Free, with real returned source links", async ({
  member: page,
}) => {
  let searches = 0;
  let requests = 0;
  const sourceUrl = "https://example.org/space";
  const evidence =
    "Ein Testbericht untersucht ein öffentliches Raumfahrtprojekt. Er nennt wissenschaftliche Forschung am Weltraum.";
  await page.route("https://s.jina.ai/**", async (route) => {
    searches++;
    expect(decodeURIComponent(route.request().url())).toContain("Raumfahrt");
    await route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      body: `[1] Title: Testquelle\n[1] URL Source: ${sourceUrl}\n[1] Description: ${evidence}`,
    });
  });
  await page.route("https://r.jina.ai/**", async (route) => {
    await route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      body: evidence,
    });
  });
  await page.route("**/_serverFn/**", async (route) => {
    const body = route.request().postData();
    if (!body) return route.fallback();
    const sent = fromJSON(JSON.parse(body) as SerovalJSON) as {
      data?: {
        messages?: { content: string }[];
        provider?: { id: string; model: string };
        systemExtra?: string;
        url?: string;
      };
    };
    if (sent.data?.url === sourceUrl)
      return route.fulfill({ json: { result: { text: evidence }, context: {} } });
    if (!sent.data?.messages || !sent.data.systemExtra?.includes("Mira in Alo News"))
      return route.fallback();
    requests++;
    expect(sent.data.provider?.id).toBe("openrouter");
    expect(sent.data.provider?.model).toBe("openrouter/free");
    const prompt = JSON.parse(sent.data.messages[0].content);
    expect(prompt.topic).toBe("Raumfahrt");
    expect(prompt.request).toContain("gültiges JSON");
    expect(prompt.sources).toHaveLength(1);
    expect(prompt.sources[0].excerpt).toContain("Raumfahrtprojekt");
    return route.fulfill({
      json: {
        result: {
          provider: "openrouter",
          model: "openrouter/free",
          task: "general",
          reply: JSON.stringify({
            title: "Raumfahrt im Überblick",
            paragraphs: [
              { text: "Das Testprojekt untersucht wissenschaftliche Themen.", sources: [1] },
              { text: "Im Bericht geht es um die Erforschung des Weltraums.", sources: [1] },
            ],
          }),
        },
        context: {},
      },
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "/news");
  await page.evaluate(async () => {
    const owner = "00000000-0000-4000-8000-000000000001";
    const path = "/src/lib/ai-providers.ts";
    const { loadProviders, saveProviders } = (await import(
      path
    )) as typeof import("../../src/lib/ai-providers");
    saveProviders(
      loadProviders(owner).map((provider) =>
        provider.id === "google" || provider.id === "openrouter"
          ? { ...provider, enabled: true, apiKey: "test-only" }
          : provider,
      ),
      owner,
    );
  });
  const button = page.getByRole("button", { name: "Artikel erstellen" });
  const model = page.getByLabel("Kostenfreies Artikel-Modell");
  await page.getByLabel("Thema für Mira").fill("Raumfahrt");
  await expect(button).toBeDisabled();
  expect(searches).toBe(0);
  expect(requests).toBe(0);
  await model.selectOption("openrouter/free");
  await button.click();
  await expect(page.getByRole("heading", { name: "Raumfahrt im Überblick" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Testquelle/ })).toHaveAttribute("href", sourceUrl);
  await expect(page.getByText("Artikel fertig.")).toBeVisible();
  expect(requests).toBe(1);
  expect(searches).toBe(1);
  const captures = () =>
    page.evaluate(async () => {
      const path = "/src/lib/alo-store.ts";
      const { listAlo } = (await import(path)) as typeof import("../../src/lib/alo-store");
      return listAlo("capture", "00000000-0000-4000-8000-000000000001").filter(
        (record) => record.body.source === "Alo News",
      );
    });
  expect(await captures()).toHaveLength(0);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Artikel kopieren" }).click();
  await expect(page.getByText("Artikel mit Quellen kopiert.")).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("[1] Testquelle – " + sourceUrl);
  expect(copied).not.toContain(evidence);
  expect(await captures()).toHaveLength(0);
  const save = page.getByRole("button", { name: "In Alo-Notizen speichern" });
  await save.click();
  await expect(page.getByText(/In deiner Alo-Schnellablage gespeichert/)).toBeVisible();
  await save.click();
  const stored = await captures();
  expect(stored).toHaveLength(1);
  expect(stored[0].body.title).toBe("Raumfahrt im Überblick");
  expect(stored[0].body.text).toBe(copied);
  expect(await problems(page)).toEqual([]);
});

for (const scheme of ["light", "dark"] as const) {
  test(`News puts the main action and first update above the dock on compact ${scheme} screens`, async ({
    member: page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.addInitScript((mode) => localStorage.setItem("alo-theme-mode", mode), scheme);
    const tables = await fillAccount(page);
    // Like wide-pages and accessibility, exclude the unrelated live battle overlay.
    tables.postfach_items = tables.postfach_items.filter(
      ({ kind }) => kind !== "battle_invitation",
    );
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await open(page, "/news");
      const action = page.getByRole("button", { name: "Artikel erstellen" });
      await expect(action).toBeVisible();
      const model = page.getByLabel("Kostenfreies Artikel-Modell");
      await expect(model).toBeVisible();
      await expect(model).toHaveValue("");
      const modelColors = await model.evaluate((element) => {
        const style = getComputedStyle(element);
        return { color: style.color, background: style.backgroundColor };
      });
      expect(modelColors).toEqual({ color: "rgb(247, 249, 255)", background: "rgb(21, 26, 52)" });
      const firstUpdate = page.locator("[data-news-entry]").first();
      await expect(firstUpdate).toBeVisible();
      const actionBox = await action.boundingBox();
      const firstBox = await firstUpdate.boundingBox();
      console.info(
        `Alo News ${width}px ${scheme}: action bottom ${Math.round(actionBox!.y + actionBox!.height)}px, first update ${Math.round(firstBox!.y)}px`,
      );
      expect(actionBox!.y + actionBox!.height).toBeLessThan(630);
      expect(firstBox!.y).toBeLessThan(760);
      const shortcuts = page.getByRole("navigation", { name: "News-Schnellzugriff" });
      const eventLink = await shortcuts
        .getByRole("link", { name: /^Saison & Alo-Events/ })
        .boundingBox();
      const inboxLink = await shortcuts
        .getByRole("link", { name: "Postfach", exact: true })
        .boundingBox();
      expect(Math.abs(eventLink!.y - inboxLink!.y)).toBeLessThan(2);
      const filterButton = page.getByRole("button", { name: "Beiträge filtern" });
      const archiveSearch = page.getByRole("searchbox", { name: "News durchsuchen" });
      await expect(filterButton).toHaveAttribute("aria-expanded", "false");
      await expect(archiveSearch).not.toBeVisible();
      await filterButton.focus();
      await page.keyboard.press("Enter");
      await expect(filterButton).toHaveAttribute("aria-expanded", "true");
      await expect(archiveSearch).toBeVisible();
      await page.keyboard.press("Tab");
      await expect(archiveSearch).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(filterButton).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(filterButton).toHaveAttribute("aria-expanded", "false");
      await expect(archiveSearch).not.toBeVisible();
      const details = page.locator("details.alo-news-hero-details");
      await expect(details).not.toHaveAttribute("open", "");
      await details.locator("summary").click();
      await expect(details.getByText(/Kein kostenpflichtiger Fallback/i)).toBeVisible();
      await details.locator("summary").click();
      await expect(details).not.toHaveAttribute("open", "");
      expect(await problems(page)).toEqual([]);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      ).toBeLessThanOrEqual(0);
    }
  });
}
