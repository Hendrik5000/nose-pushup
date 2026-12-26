import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { miraHistoryPreview, searchMiraHistory } from "../src/lib/mira-history-search.ts";

const sessions = [
  {
    id: "one",
    title: "Sport",
    messages: [
      { role: "user", content: "Fussball und Ernährung" },
      { role: "assistant", content: "Schüler trainieren.", plan: { synthetic: true } },
      { role: "user", content: "Danke" },
    ],
  },
  { id: "two", title: "Reise", messages: [{ role: "user", content: "Urlaub in Köln" }] },
  { id: "three", title: "Leer", messages: [] },
];

test("all saved messages, not just the title or newest message, can match", () => {
  assert.deepEqual(
    searchMiraHistory(sessions, "Fußball", "all").map((s) => s.id),
    ["one"],
  );
  assert.deepEqual(
    searchMiraHistory(sessions, "SCHULER ernahrung", "all").map((s) => s.id),
    ["one"],
  );
  assert.deepEqual(searchMiraHistory(sessions, "KOLN REISE", "plans"), []);
  assert.deepEqual(
    searchMiraHistory(sessions, "KOLN REISE", "all").map((s) => s.id),
    ["two"],
  );
  assert.deepEqual(
    searchMiraHistory(sessions, " ", "all").map((s) => s.id),
    ["one", "two", "three"],
  );
});
test("matching history preview uses the relevant older message; no query preserves latest", () => {
  assert.equal(miraHistoryPreview(sessions[0], "FUSSBALL"), "Du: Fussball und Ernährung");
  assert.equal(miraHistoryPreview(sessions[0], ""), "Du: Danke");
  assert.equal(miraHistoryPreview(sessions[2], "Leer"), "Noch keine Nachrichten");
  const long = {
    title: "Test",
    messages: [{ role: "assistant", content: "word ".repeat(40) + "Fußball " + "abc ".repeat(50) }],
  };
  const preview = miraHistoryPreview(long, "fussball");
  assert.match(preview, /Fußball/);
  assert.match(preview, /…/);
  assert.ok(preview.length < 200);
});
test("supplied local account history is searched without altering order or sending data", () => {
  assert.deepEqual(searchMiraHistory([sessions[1]], "Fußball", "all"), []);
  assert.equal(sessions[0].messages.at(-1)?.content, "Danke");
  const page = readFileSync("src/components/mira/SuperAiPage.tsx", "utf8");
  assert.match(page, /searchMiraHistory\(sessions, sessionQuery, sessionFilter\)/);
  assert.match(page, /miraHistoryPreview\(session, sessionQuery\)/);
  assert.match(page, /maxLength=\{120\}/);
});
