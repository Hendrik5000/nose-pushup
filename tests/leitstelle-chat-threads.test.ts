import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  indexLeitstelleReplies,
  loadedLeitstelleContext,
} from "../src/lib/leitstelle-chat-threads.ts";

test("loaded replies are grouped directly, sorted and never leak a missing parent", () => {
  const rows = [
    { id: 8, replyTo: 4 },
    { id: 1, replyTo: null },
    { id: 4, replyTo: 1 },
    { id: 11, replyTo: 77 },
    { id: 5, replyTo: 1 },
    { id: 12, replyTo: 12 },
  ];
  const threads = indexLeitstelleReplies(rows);
  assert.deepEqual(
    threads.get(1)?.map((m) => m.id),
    [4, 5],
  );
  assert.deepEqual(
    threads.get(4)?.map((m) => m.id),
    [8],
  );
  assert.equal(threads.has(77), false);
  assert.equal(threads.has(12), false);
  assert.equal(indexLeitstelleReplies([]).size, 0);
  assert.deepEqual(
    rows.map((m) => m.id),
    [8, 1, 4, 11, 5, 12],
  );
});
test("actual private panel reveals only loaded direct references, without additional network actions", () => {
  const source = readFileSync(
    new URL("../src/components/admin/LeitstelleChatPanel.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /useMemo\(\(\) => indexLeitstelleReplies\(messages\), \[messages\]\)/);
  assert.match(source, /connected && directReplies && directReplies.length > 0/);
  const details = source.slice(
    source.indexOf("{connected && directReplies"),
    source.indexOf("</details>", source.indexOf("{connected && directReplies")),
  );
  assert.match(details, /geladene Antworten/);
  assert.match(details, /jumpToMessage\(item.id\)/);
  assert.doesNotMatch(details, /request\(|submit\(|setReply\(/);
  assert.match(source, /setMessages\(\[\]\)/);
});

test("nested context follows only existing chronological ancestors", () => {
  const rows = [
    { id: 1, replyTo: null },
    { id: 2, replyTo: null },
    { id: 3, replyTo: 1 },
    { id: 4, replyTo: 2 },
    { id: 6, replyTo: 3 },
  ];
  const byId = new Map(rows.map((item) => [item.id, item]));
  assert.deepEqual(loadedLeitstelleContext(rows[4], byId), {
    ancestors: [rows[0], rows[2]],
    stop: "root",
  });
  assert.deepEqual(loadedLeitstelleContext(rows[0], byId), {
    ancestors: [],
    stop: "root",
  });
  byId.delete(1);
  assert.deepEqual(loadedLeitstelleContext(rows[4], byId), {
    ancestors: [rows[2]],
    stop: "missing",
  });
});

test("context is bounded and rejects nondecreasing or mismatched parent references", () => {
  const rows = Array.from({ length: 14 }, (_, i) => ({
    id: i + 1,
    replyTo: i === 0 ? null : i,
  }));
  const byId = new Map(rows.map((item) => [item.id, item]));
  const result = loadedLeitstelleContext(rows[13], byId);
  assert.equal(result.stop, "limit");
  assert.deepEqual(
    result.ancestors.map((item) => item.id),
    [4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
  );
  assert.equal(loadedLeitstelleContext(rows[10], byId).stop, "root");
  assert.equal(loadedLeitstelleContext({ id: 8, replyTo: 8 }, byId).stop, "invalid");
  assert.equal(loadedLeitstelleContext({ id: 8, replyTo: 9 }, byId).stop, "invalid");
  assert.equal(loadedLeitstelleContext({ id: 8, replyTo: 0 }, byId).stop, "invalid");
  byId.set(13, rows[11]);
  assert.deepEqual(loadedLeitstelleContext(rows[13], byId), {
    ancestors: [],
    stop: "missing",
  });
});

test("nested context disclosure stays inside confirmed visible history and only jumps locally", () => {
  const source = readFileSync(
    new URL("../src/components/admin/LeitstelleChatPanel.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /\{connected &&\s*messages\.map/);
  assert.match(source, /quoted\?\.replyTo != null \? loadedLeitstelleContext\(m, byId\) : null/);
  assert.match(source, /\{connected && context && context\.ancestors\.length > 0 &&/);
  const start = source.indexOf("{connected && context &&");
  const section = source.slice(start, source.indexOf("</details>", start));
  assert.match(section, /Antwortkontext/);
  assert.match(section, /Früherer Beitrag noch nicht geladen/);
  assert.match(section, /jumpToMessage\(item.id\)/);
  assert.doesNotMatch(section, /request\(|submit\(|setReply\(|clipboard/);
});
