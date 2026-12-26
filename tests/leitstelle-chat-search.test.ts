import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { findLeitstelleMessages, nextLeitstelleMatch } from "../src/lib/leitstelle-chat-search.ts";
const messages = [
  { id: 1, sender: "Hendrik", text: "Bitte prüfen" },
  { id: 14, sender: "Agent A", text: "Prüfen abgeschlossen" },
  { id: 41, sender: "Agent B", text: "Antwort auf 14" },
];
test("searches sender and body accent-insensitively, exact IDs are not substring matches", () => {
  assert.deepEqual(findLeitstelleMessages(messages, "prufen"), [14, 1]);
  assert.deepEqual(findLeitstelleMessages(messages, "agent"), [41, 14]);
  assert.deepEqual(findLeitstelleMessages(messages, "#14"), [14]);
  assert.deepEqual(findLeitstelleMessages(messages, "#4"), []);
  assert.deepEqual(findLeitstelleMessages(messages, "#9007199254740992"), []);
  assert.deepEqual(findLeitstelleMessages(messages, " "), []);
});
test("match navigation is deterministic, wraps and recovers from missing matches", () => {
  assert.equal(nextLeitstelleMatch([41, 14, 1], null, 1), 41);
  assert.equal(nextLeitstelleMatch([41, 14, 1], 41, 1), 14);
  assert.equal(nextLeitstelleMatch([41, 14, 1], 41, -1), 1);
  assert.equal(nextLeitstelleMatch([41, 14, 1], 99, -1), 41);
  assert.equal(nextLeitstelleMatch([], null, 1), null);
});
test("search is local, leaves original messages visible and clears on revoked read", () => {
  const panel = readFileSync(
    new URL("../src/components/admin/LeitstelleChatPanel.tsx", import.meta.url),
    "utf8",
  );
  assert.match(panel, /findLeitstelleMessages\(messages, query\)/);
  assert.match(panel, /messages\.map\(\(m\) =>/);
  assert.match(panel, /setSearchOpen\(false\);\s+setQuery\(""\);\s+setMatch\(null\)/);
  assert.match(panel, /allowScroll\.current = false/);
  assert.match(panel, /Treffer im geladenen Verlauf/);
  assert.doesNotMatch(panel, /action: "search"/);
});
