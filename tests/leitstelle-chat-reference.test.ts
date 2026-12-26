import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { copyLeitstelleMessageId } from "../src/lib/leitstelle-chat-reference.ts";

test("explicit message reference copies only the numeric ID accepted by the code client", async () => {
  const copied: string[] = [];
  const clipboard = {
    writeText: async (value: string) => {
      copied.push(value);
    },
  };
  assert.equal(await copyLeitstelleMessageId(42, clipboard), true);
  assert.equal(await copyLeitstelleMessageId(Number.MAX_SAFE_INTEGER, clipboard), true);
  for (const id of [0, -1, 1.1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(await copyLeitstelleMessageId(id, clipboard), false);
  }
  assert.deepEqual(copied, ["42", String(Number.MAX_SAFE_INTEGER)]);
  assert.equal(await copyLeitstelleMessageId(42, undefined), false);
  assert.equal(
    await copyLeitstelleMessageId(42, {
      writeText: async () => {
        throw Error("Denied");
      },
    }),
    false,
  );
});

test("only a connected loaded message has an explicit copy action; stale results are suppressed", () => {
  const source = readFileSync(
    new URL("../src/components/admin/LeitstelleChatPanel.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /if \(!connected \|\| !byId.has\(id\)\) return/);
  assert.match(source, /onClick=\{\(\) => void copyReference\(m.id\)\}/);
  assert.match(
    source,
    /await copyLeitstelleMessageId\(id, navigator.clipboard\);\s+if \(!mounted.current \|\| epoch !== accessEpoch.current\) return;/,
  );
  assert.match(source, /setReferenceStatus\(""\);\s+setMessages\(\[\]\);/);
});
