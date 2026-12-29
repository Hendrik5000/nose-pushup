import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { rankAloSearch, searchExcerpt, searchExcerptParts } from "../src/lib/alo-search-ranking.ts";
import { readChatStoreForSearch } from "../src/lib/local-chat.ts";

test("German aliases rank close titles first; every token must match", () => {
  const entries = [
    { title: "Programme", text: "Suchen nach Einstellungen für Geräte", source: "Training" },
    { title: "Geräte", text: "Verbindungen", source: "Einstellungen" },
    { title: "Straße", text: "Orte", source: "Alo" },
  ];
  assert.equal(rankAloSearch(entries, "Geraete")[0], entries[1]);
  assert.equal(rankAloSearch(entries, "gerate")[0], entries[1]);
  assert.equal(rankAloSearch(entries, "STRASSE")[0], entries[2]);
  assert.equal(rankAloSearch(entries, "Geräte Verbindungen").length, 1);
  assert.equal(rankAloSearch(entries, "%__").length, 0);
  assert.equal(rankAloSearch(entries, "nicht vorhanden").length, 0);
});
test("local Nexus search is scoped and never seeds or writes storage", () => {
  const own = { rooms: [], messages: [{ content: "own" }], dms: [] };
  const data = new Map([
    ["nose-pushup-local-chat:own", JSON.stringify(own)],
    ["nose-pushup-local-chat:other", JSON.stringify({ ...own, messages: [{ content: "other" }] })],
  ]);
  const globals = globalThis as unknown as { window?: unknown; localStorage?: unknown };
  const oldWindow = globals.window,
    oldStorage = globals.localStorage;
  let writes = 0;
  try {
    globals.window = {};
    globals.localStorage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: () => {
        writes++;
      },
    };
    assert.deepEqual(readChatStoreForSearch("own"), own);
    assert.equal(readChatStoreForSearch("missing"), null);
    assert.equal(readChatStoreForSearch(""), null);
    assert.equal(writes, 0);
  } finally {
    if (oldWindow === undefined) delete globals.window;
    else globals.window = oldWindow;
    if (oldStorage === undefined) delete globals.localStorage;
    else globals.localStorage = oldStorage;
  }
});
test("component keeps initial suggestions public and personal reads scoped to explicit submit", () => {
  const source = readFileSync(
    new URL("../src/components/alo/GlobalSearch.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /key=\{props\.userId \+ ":" \+ getAloOwnerEpoch\(\)\}/);
  assert.match(source, /listAlo\("mira", userId\)/);
  assert.doesNotMatch(source, /loadSessions\(|loadChatStore\(/);
  assert.match(source, /PROFILE_SETTINGS_CATEGORIES.map/);
  assert.match(source, /APP_SETTINGS_ENTRIES.map/);
  assert.match(source, /rankAloSearch\(PUBLIC_HITS, query\)/);
  assert.match(source, /getAloOwner\(\) !== userId/);
  assert.match(source, /finalAuth.session\?\.user.id !== userId/);
  assert.match(source, /request.current \+= 1/);
});

test("long search excerpts show a matching passage without splitting emoji or modifying source", () => {
  const source =
    "Anfang ".repeat(80) +
    "Das Geraete-Protokoll wurde erfolgreich beendet. " +
    "Ende 🚗 ".repeat(80);
  const excerpt = searchExcerpt(source, "Geräte");
  assert.ok(excerpt.includes("Geraete-Protokoll"));
  assert.ok(
    searchExcerptParts(source, "Geräte").some(
      (part) => part.match && part.text === "Geraete-Protokoll",
    ),
  );
  assert.ok(excerpt.startsWith("…"));
  assert.ok(excerpt.endsWith("…"));
  assert.ok(Array.from(excerpt).length <= 224);
  assert.equal(searchExcerpt("Kurzer Text", "Text"), "Kurzer Text");
});
