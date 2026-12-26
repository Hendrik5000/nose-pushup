import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { indexLeitstelleReplies } from "../src/lib/leitstelle-chat-threads.ts";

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
