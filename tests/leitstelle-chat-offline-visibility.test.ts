import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";

const source = readFileSync(
  new URL("../src/components/admin/LeitstelleChatPanel.tsx", import.meta.url),
  "utf8",
);

test("private transcript, search, draft and copied reference are hidden until access is confirmed", () => {
  for (const fragment of [
    "{connected && referenceStatus && (",
    "{connected && searchOpen && (",
    "{connected &&",
    "messages.map((m) => {",
    "onSubmit={submit}",
  ]) {
    assert.ok(source.includes(fragment));
  }
  assert.match(source, /\{connected &&\s+messages\.map\(\(m\) =>/);
  assert.match(source, /\{connected && \(\s*<form[^>]*onSubmit=\{submit\}/);
  assert.match(source, /Der private Verlauf wird erst nach bestätigtem Chat-Zugriff angezeigt/);
});

test("temporary read failure hides cached content but does not discard an unsent draft; revocation discards it", async () => {
  const block = source.match(
    /const refresh = useCallback\(async \(\) => \{([\s\S]*?)\n {2}\}, \[request, merge, denyRead\]\);/,
  )?.[1];
  assert.ok(block);
  const responses = [
    { ok: false, status: 503 },
    { ok: true, messages: [], cursor: 9, hasMore: false },
    { ok: false, status: 403 },
  ];
  let connected = true;
  let draft = "not yet sent";
  let cached = ["prior private message"];
  const ctx = {
    request: async () => responses.shift(),
    mounted: { current: true },
    accessEpoch: { current: 0 },
    refreshing: { current: false },
    cursor: { current: 9 },
    merge: () => assert.fail("no messages to merge"),
    setConnected: (value: boolean) => (connected = value),
    setStatus: () => {},
    denyRead: () => {
      connected = false;
      draft = "";
      cached = [];
    },
  };
  const refresh = vm.runInNewContext(
    `(async () => {${block.replace("const batch: LeitstelleChatMessage[] = [];", "const batch = [];")}})`,
    ctx,
  );
  await refresh();
  assert.equal(connected, false);
  assert.equal(draft, "not yet sent");
  assert.equal(cached.length, 1);
  await refresh();
  assert.equal(connected, true);
  assert.equal(draft, "not yet sent");
  await refresh();
  assert.equal(connected, false);
  assert.equal(draft, "");
  assert.equal(cached.length, 0);
  const deny = source.slice(source.indexOf("const denyRead"), source.indexOf("const refresh ="));
  for (const call of ['setText("")', "setMessages([])", "setReply(null)", "setRetry(null)"]) {
    assert.ok(deny.includes(call));
  }
});
