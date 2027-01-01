import assert from "node:assert/strict";
import { test } from "node:test";
import { setAloOwner } from "../src/lib/alo-store.ts";
import {
  miraServePage,
  miraServePageText,
  runMiraSiteAction,
  setMiraBrowserAgentForTests,
} from "../src/lib/mira-browser-agent.ts";

import {
  browserStepsToSystemBlock,
  extractWebTarget,
  hasWebIntent,
  miraWebSearch,
  miraReadPage,
  parseJinaSearchResults,
  setMiraBrowserFetchForTests,
  takeBrowserOpenUrl,
  rememberBrowserOpenUrl,
  BROWSER_HANDOFF_TTL_MS,
} from "../src/lib/mira-browser.ts";

test("web intents are detected for searches, urls and current-events questions", () => {
  assert.ok(hasWebIntent("Suche im Web nach Push-Up Weltrekord"));
  assert.ok(hasWebIntent("recherchiere im internet: bundesliga Spieltag"));
  assert.ok(hasWebIntent("Öffne tagesschau.de"));
  assert.ok(hasWebIntent("https://www.heise.de/news/artikel"));
  assert.ok(hasWebIntent("Was gibt es aktuell für Nachrichten?"));
  assert.ok(hasWebIntent("aktuelle Ergebnisse der Bundesliga"));
  assert.equal(hasWebIntent("Erkläre mir das Kreuzheben-Grundmuster"), false);
  assert.equal(hasWebIntent("Schreibe ein Gedicht über den Herbst"), false);
});

test("web targets are extracted as url or search query", () => {
  assert.deepEqual(extractWebTarget("Öffne https://www.tagesschau.de/inland"), {
    kind: "url",
    value: "https://www.tagesschau.de/inland",
  });
  assert.deepEqual(extractWebTarget("öffne heise.de bitte"), {
    kind: "url",
    value: "https://heise.de",
  });
  const query = extractWebTarget("Suche im Web nach Push-Up Weltrekord");
  assert.equal(query?.kind, "query");
  assert.match((query as { value: string }).value, /Push-Up Weltrekord/);
  assert.equal(extractWebTarget("Hilf mir beim Training"), null);
});

test("jina search results are parsed into titles, urls and snippets", () => {
  const raw = [
    "[1] Title: Erster Treffer",
    "URL Source: https://example.com/eins",
    "Description: Beschreibung eins",
    "",
    "[2] Title: Zweiter Treffer",
    "URL Source: https://example.com/zwei",
    "Snippet-Text ohne Description",
  ].join("\n");
  const parsed = parseJinaSearchResults(raw);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].title, "Erster Treffer");
  assert.equal(parsed[0].url, "https://example.com/eins");
  assert.equal(parsed[1].snippet.includes("Snippet-Text"), true);
});

test("miraWebSearch uses jina and falls back to wikipedia", async () => {
  setMiraBrowserFetchForTests(async (url) => {
    if (String(url).includes("s.jina.ai")) {
      return new Response("keine nutzbaren ergebnisse", { status: 200 });
    }
    assert.ok(String(url).includes("de.wikipedia.org"));
    return new Response(
      JSON.stringify([
        "query",
        ["Krafttraining"],
        ["Krafttraining verbessert die Kraft"],
        ["https://de.wikipedia.org/wiki/Krafttraining"],
      ]),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  });
  try {
    const results = await miraWebSearch("Krafttraining");
    assert.equal(results.length, 1);
    assert.equal(results[0].title, "Krafttraining");
    assert.equal(results[0].url, "https://de.wikipedia.org/wiki/Krafttraining");
  } finally {
    setMiraBrowserFetchForTests(undefined);
  }
});

test("browser steps become an untrusted system block with the raw results", () => {
  const block = browserStepsToSystemBlock(
    [
      { kind: "search", query: "Bundesliga", resultCount: 2 },
      { kind: "read", url: "https://example.com", title: "Beispiel", chars: 120 },
    ],
    "Treffer 1\nTreffer 2",
  );
  assert.match(block, /untrusted Kontext/);
  assert.match(block, /Websuche „Bundesliga“ mit 2 Treffern/);
  assert.match(block, /Gelesene Seite: Beispiel/);
  assert.match(block, /Web-Kontext Beginn/);
  assert.match(block, /Treffer 1/);
  const empty = browserStepsToSystemBlock([]);
  assert.equal(empty, "");
});

test("browser handoff is one-time, expires and belongs to the current account session", () => {
  const now = Date.now;
  const start = now();
  try {
    setAloOwner("a");
    assert.ok(rememberBrowserOpenUrl("https://example.com/gelesen"));
    assert.equal(takeBrowserOpenUrl(), "https://example.com/gelesen");
    assert.equal(takeBrowserOpenUrl(), null);
    const cancelOld = rememberBrowserOpenUrl("https://example.com/old");
    const cancelNew = rememberBrowserOpenUrl("https://example.com/new");
    cancelOld?.();
    assert.equal(takeBrowserOpenUrl(), "https://example.com/new");
    cancelNew?.();
    const cancelFailed = rememberBrowserOpenUrl("https://example.com/failed");
    cancelFailed?.();
    assert.equal(takeBrowserOpenUrl(), null);
    assert.ok(rememberBrowserOpenUrl("https://example.com/secret"));
    setAloOwner("b");
    setAloOwner("a");
    assert.equal(takeBrowserOpenUrl(), null);
    assert.ok(rememberBrowserOpenUrl("https://example.com/old"));
    Date.now = () => start + BROWSER_HANDOFF_TTL_MS + 100;
    assert.equal(takeBrowserOpenUrl(), null);
    assert.equal(rememberBrowserOpenUrl("https://a:b@example.com/"), null);
    assert.equal(rememberBrowserOpenUrl("javascript:alert(1)"), null);
    assert.equal(rememberBrowserOpenUrl("https://example.com/\n"), null);
    assert.equal(takeBrowserOpenUrl(), null);
    setAloOwner(null);
    assert.equal(rememberBrowserOpenUrl("https://example.com/"), null);
  } finally {
    Date.now = now;
    setAloOwner(null);
    takeBrowserOpenUrl();
  }
});

test("private web links are not forwarded by Mira's automatic reader or search", async () => {
  let calls = 0;
  setMiraBrowserFetchForTests(async () => {
    calls++;
    throw new Error("unexpected network");
  });
  try {
    assert.deepEqual(extractWebTarget("öffne example.com?token=synthetic"), {
      kind: "url",
      value: "https://example.com?token=synthetic",
    });
    assert.equal(await miraReadPage("https://example.com?token=synthetic"), "");
    assert.deepEqual(await miraWebSearch("finde example.com?token=synthetic"), []);
    assert.equal(calls, 0);
  } finally {
    setMiraBrowserFetchForTests(undefined);
  }
});

test("Mira site actions and server-reader adapter decline private addresses before a fetch", async () => {
  let calls = 0;
  setMiraBrowserAgentForTests(async () => {
    calls++;
    throw new Error("unexpected server request");
  });
  setMiraBrowserFetchForTests(async () => {
    calls++;
    throw new Error("unexpected reader request");
  });
  try {
    const url = "https://example.com/invite?token=synthetic";
    assert.equal(await miraServePage(url), null);
    assert.equal(await miraServePageText(url), "");
    assert.equal((await runMiraSiteAction("klicke auf Test", url)).kind, "failed");
    assert.equal(calls, 0);
  } finally {
    setMiraBrowserAgentForTests(undefined);
    setMiraBrowserFetchForTests(undefined);
  }
});

test("News strict search does not synthesize missing Wikipedia source URLs", async () => {
  setMiraBrowserFetchForTests(async (url) => {
    if (url.includes("s.jina.ai")) return new Response("Keine Ergebnisse", { status: 200 });
    return new Response(
      JSON.stringify([
        "Raumfahrt",
        ["Raumfahrt", "Astronomie"],
        ["Raumfahrtbeschreibung", "Astronomiebeschreibung"],
        ["", "https://de.wikipedia.org/wiki/Astronomie"],
      ]),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  });
  try {
    assert.equal((await miraWebSearch("Raumfahrt")).length, 2);
    const results = await miraWebSearch("Raumfahrt", { strictReturnedUrls: true });
    assert.deepEqual(
      results.map((result) => result.url),
      ["https://de.wikipedia.org/wiki/Astronomie"],
    );
  } finally {
    setMiraBrowserFetchForTests(undefined);
  }
});
