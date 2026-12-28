/**
 * Alo-Browser: Verlauf, offene Tabs, Vorschläge und Leseansicht als reine Funktionen.
 */
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { browserAnswer, browserPageExtract } from "../src/lib/browser-answer";
import { publishBrowserBar, readBrowserBar } from "../src/lib/browser-bar";
import {
  addBookmark,
  browserVisitDays,
  clearBrowserVisits,
  emptyBrowserExtras,
  MAX_BROWSER_TABS,
  MAX_BROWSER_VISITS,
  normalizeBrowserExtras,
  recordBrowserVisit,
  removeBrowserVisit,
  saveBrowserTabs,
  setBrowserVisitsOff,
  type BrowserExtrasStore,
  type BrowserPlace,
} from "../src/lib/browser-extras";
import {
  browserAddressLabel,
  browserExcerpt,
  browserHost,
  browserPageTitle,
  browserReaderBlocks,
  browserReaderTitle,
  browserSearchEngine,
  browserSuggestions,
} from "../src/lib/browser-omnibox";
import { parseJinaSearchResults } from "../src/lib/mira-browser";

const page = (value: string, title = value): BrowserPlace => ({ kind: "url", value, title });
const search = (value: string): BrowserPlace => ({ kind: "search", value, title: value });
const visit = (store: BrowserExtrasStore, place: BrowserPlace, at: string) =>
  recordBrowserVisit(store, place, new Date(at));

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("a repeated visit moves up and counts instead of appearing twice", () => {
  let store = visit(emptyBrowserExtras(), page("https://www.tagesschau.de/"), "2026-12-27T10:00Z");
  store = visit(store, search("krafttraining"), "2026-12-27T11:00Z");
  store = visit(store, page("https://tagesschau.de"), "2026-12-28T09:00Z");
  assert.deepEqual(
    store.visits?.map(({ value, count }) => [value, count]),
    [
      ["https://tagesschau.de", 2],
      ["krafttraining", 1],
    ],
  );
  assert.equal(removeBrowserVisit(store, search("krafttraining")).visits?.length, 1);
  assert.equal(clearBrowserVisits(store).visits, undefined);
});

test("links that may hold private information never reach the history or the saved tabs", () => {
  const secret = page("https://example.org/reset?token=abc123");
  const store = visit(emptyBrowserExtras(), secret, "2026-12-28T09:00Z");
  assert.equal(store.visits, undefined);
  assert.equal(saveBrowserTabs(store, [secret], 0).tabs, undefined);
  // A stored file that was changed by hand gets the same check.
  const tampered = { ...secret, at: "2026-12-28T09:00:00Z", count: 1 };
  const read = normalizeBrowserExtras({ visits: [tampered], tabs: [secret, page("javascript:x")] });
  assert.equal(read.visits, undefined);
  assert.equal(read.tabs, undefined);
});

test("switching the history off deletes it and keeps it empty", () => {
  let store = visit(emptyBrowserExtras(), page("https://example.org/"), "2026-12-28T09:00Z");
  store = setBrowserVisitsOff(store, true);
  assert.equal(store.visits, undefined);
  store = visit(store, page("https://example.org/"), "2026-12-28T09:01Z");
  assert.equal(store.visits, undefined);
  store = visit(setBrowserVisitsOff(store, false), search("wieder an"), "2026-12-28T09:02Z");
  assert.equal(store.visits?.length, 1);
});

test("history and tabs stay bounded", () => {
  let store = emptyBrowserExtras();
  for (let i = 0; i < MAX_BROWSER_VISITS + 20; i++)
    store = visit(store, search(`Suche ${i}`), "2026-12-28T09:00Z");
  assert.equal(store.visits?.length, MAX_BROWSER_VISITS);
  const many = Array.from({ length: MAX_BROWSER_TABS + 5 }, (_, i) => search(`Tab ${i}`));
  assert.equal(saveBrowserTabs(store, many, 0).tabs?.length, MAX_BROWSER_TABS);
});

test("open tabs come back with the right one in front, without the empty ones", () => {
  const open = [null, page("https://example.org/a"), null, search("zweiter"), null];
  const saved = saveBrowserTabs(emptyBrowserExtras(), open, 2);
  assert.deepEqual(
    saved.tabs?.map((tab) => tab.value),
    ["https://example.org/a", "zweiter"],
  );
  // The empty tab in front is gone; the next one takes its place.
  assert.equal(saved.activeTab, 1);
  assert.deepEqual(normalizeBrowserExtras(JSON.parse(JSON.stringify(saved))), saved);
  assert.equal(normalizeBrowserExtras({ ...saved, activeTab: 9 }).activeTab, 0);
});

test("the history is grouped into today, yesterday and dated days", () => {
  const now = new Date(2026, 11, 28, 12);
  const at = (day: number) => new Date(2026, 11, day, 9).toISOString();
  const visits = [28, 28, 27, 24].map((day, i) => ({ ...search(`s${i}`), at: at(day), count: 1 }));
  const days = browserVisitDays(visits, now);
  assert.deepEqual(
    days.map((day) => [day.label, day.visits.length]),
    [
      ["Heute", 2],
      ["Gestern", 1],
      ["Donnerstag, 24. Dezember", 1],
    ],
  );
});

test("suggestions come from this device, best match first and each place once", () => {
  let store = visit(
    emptyBrowserExtras(),
    page("https://www.tagesschau.de/wetter", "Wetter heute"),
    "2026-12-28T08:00Z",
  );
  store = visit(store, search("tagebuch schreiben"), "2026-12-28T09:00Z");
  store = visit(store, page("https://tagesschau.de/", "Tagesschau"), "2026-12-28T07:00Z");
  store = visit(store, page("https://tagesschau.de/", "Tagesschau"), "2026-12-28T07:30Z");
  const marked = addBookmark(store, "https://www.tagesschau.de/", "Tagesschau", "b1");
  assert.ok(typeof marked !== "string");
  store = marked as BrowserExtrasStore;
  const tabs = [{ ...page("https://tagesschau.de", "Tagesschau"), id: "7" }];
  const found = browserSuggestions("Tage", store, tabs);
  assert.deepEqual(
    found.map((item) => [item.source, item.title]),
    [
      ["tab", "Tagesschau"],
      ["visit", "Wetter heute"],
      ["visit", "tagebuch schreiben"],
    ],
  );
  assert.equal(found[0].tabId, "7");
  assert.deepEqual(
    browserSuggestions("", store, tabs).map((item) => item.source),
    ["visit", "visit", "visit"],
  );
  assert.deepEqual(browserSuggestions("gibt es nicht", store, tabs), []);
});

test("addresses and titles are shown the way people read them", () => {
  assert.equal(browserHost("https://www.heise.de/news"), "heise.de");
  assert.equal(
    browserAddressLabel("https://de.wikipedia.org/wiki/%C3%96l/"),
    "de.wikipedia.org/wiki/Öl",
  );
  assert.equal(browserAddressLabel("https://example.org/%E0%A4%A"), "example.org/%E0%A4%A");
  assert.equal(browserPageTitle("<head><title>\n  Eine   Seite </title></head>"), "Eine Seite");
  assert.equal(browserPageTitle("<h1>ohne</h1>"), "");
  assert.equal(browserReaderTitle("Title: Hallo\n\nMarkdown Content:\nText"), "Hallo");
  assert.equal(browserSearchEngine("https://www.google.de/"), "google.de");
  assert.equal(browserSearchEngine("https://www.google.de/maps"), null);
  assert.equal(browserExcerpt("<style>x</style><p>Erster</p><p>Zweiter</p>", ""), "Erster Zweiter");
});

test("the reading view keeps headings, lists and links and drops images", () => {
  const blocks = browserReaderBlocks(
    [
      "Title: Titel",
      "Markdown Content:",
      "Überschrift",
      "-----------",
      "Ein **wichtiger** Absatz",
      "über zwei Zeilen mit [Link](https://example.org/x).",
      "",
      "![Bild](https://example.org/bild.png)",
      "* eins",
      "* zwei",
      "## Schluss",
    ].join("\n"),
  );
  assert.deepEqual(blocks, [
    { kind: "heading", parts: [{ text: "Überschrift" }] },
    {
      kind: "text",
      parts: [
        { text: "Ein wichtiger Absatz über zwei Zeilen mit " },
        { text: "Link", href: "https://example.org/x" },
        { text: "." },
      ],
    },
    { kind: "list", items: [[{ text: "eins" }], [{ text: "zwei" }]] },
    { kind: "heading", parts: [{ text: "Schluss" }] },
  ]);
});

test("search results keep their title when every line carries the number", () => {
  const [first, second] = parseJinaSearchResults(
    "[1] Title: Eins\n[1] URL Source: https://example.org/1\n[1] Description: Text\n\n[2] Title: Zwei\n[2] URL Source: https://example.org/2",
  );
  assert.deepEqual(first, { title: "Eins", url: "https://example.org/1", snippet: "Text" });
  assert.equal(second.title, "Zwei");
});

test("without an answer from the service there is no made-up answer", async () => {
  globalThis.fetch = async () => new Response("kaputt", { status: 500 });
  assert.equal(await browserAnswer("System", "Frage"), null);
  globalThis.fetch = async () => new Response("<!doctype html><p>Fehlerseite</p>");
  assert.equal(await browserAnswer("System", "Frage"), null);
  globalThis.fetch = async () => Response.json({ choices: [{ message: { content: "Ja." } }] });
  assert.equal(await browserAnswer("System", "Frage"), "Ja.");
  assert.equal(browserPageExtract("kurz\nhttps://example.org"), "");
  assert.match(browserPageExtract("Ein Satz, der lang genug ist, um etwas auszusagen."), /^• Ein/);
});

test("the bottom bar forgets the browser once it is closed", () => {
  publishBrowserBar({ canGoBack: true, canGoForward: false, tabCount: 3 });
  assert.deepEqual(readBrowserBar(), { canGoBack: true, canGoForward: false, tabCount: 3 });
  publishBrowserBar();
  assert.deepEqual(readBrowserBar(), { canGoBack: false, canGoForward: false, tabCount: 1 });
});
