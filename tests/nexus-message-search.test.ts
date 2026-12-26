import test from "node:test";
import assert from "node:assert/strict";
import { NEXUS_SEARCH_LIMIT, searchNexusMessages } from "../src/lib/nexus-message-search.ts";

const item = (id: string, content: string) => ({ id, content });

test("Multi-word matching is case, accent and ß tolerant within one loaded message", () => {
  const rows = [item("1", "Grüße aus der Stadt"), item("2", "Stadt"), item("3", "Grüße")];
  const result = searchNexusMessages(rows, "STADT gruesse");
  assert.deepEqual(
    result.hits.map((m) => m.id),
    [],
  );
  assert.deepEqual(
    searchNexusMessages(rows, "STADT grusse").hits.map((m) => m.id),
    ["1"],
  );
});
test("Terms cannot be joined across messages; whitespace and duplicates are harmless", () => {
  const rows = [item("1", "Auto"), item("2", "Hafen"), item("3", "Hafen mit Auto")];
  assert.deepEqual(
    searchNexusMessages(rows, " auto   hafen auto ").hits.map((m) => m.id),
    ["3"],
  );
  assert.equal(searchNexusMessages(rows, "   ").total, 0);
});
test("Shows total and last 40 results without changing order or original rows", () => {
  const rows = Array.from({ length: 60 }, (_, i) => item(String(i), "Auto"));
  const result = searchNexusMessages(rows, "Auto");
  assert.equal(result.total, 60);
  assert.equal(result.hits.length, 40);
  assert.equal(result.hits[0].id, "20");
  assert.equal(result.hits.at(-1)?.id, "59");
  assert.deepEqual(rows[0], item("0", "Auto"));
});
test("Long messages show context near the actual match instead of only the beginning", () => {
  const original = "🦊 ".repeat(120) + "die Straße in Köln" + " hinten".repeat(100);
  const result = searchNexusMessages([item("1", original)], "strasse koln");
  assert.equal(result.total, 1);
  assert.match(result.hits[0].excerpt, /Straße in Köln/);
  assert.ok(result.hits[0].excerpt.startsWith("…"));
  assert.ok(result.hits[0].excerpt.endsWith("…"));
  assert.equal(result.hits[0].content, original);
});
test("Limits queries and preserves decomposed accents and original text", () => {
  const row = item("1", "e\u0301".repeat(75) + " " + "x".repeat(NEXUS_SEARCH_LIMIT));
  assert.equal(searchNexusMessages([row], "x".repeat(NEXUS_SEARCH_LIMIT) + "ignored").total, 1);
  assert.equal(searchNexusMessages([row], "eee").total, 1);
});
