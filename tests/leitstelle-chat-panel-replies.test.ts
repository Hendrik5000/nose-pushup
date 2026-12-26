import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
const source = readFileSync(
  new URL("../src/components/admin/LeitstelleChatPanel.tsx", import.meta.url),
  "utf8",
);

test("account and code participants show stable message IDs and reply navigation", () => {
  assert.match(source, /Nachrichten-ID \$\{m.id\}/);
  assert.match(source, /id=\{`leitstelle-message-\$\{m.id\}`\}/);
  assert.match(source, /disabled=\{!quoted\}/);
  assert.match(source, /if \(m.replyTo !== null\) jumpToMessage\(m.replyTo\)/);
  assert.match(source, /document.getElementById\(`leitstelle-message-\$\{id\}`\)/);
  assert.match(source, /original\?\.scrollIntoView\(\{ block: "nearest" \}\)/);
  assert.match(source, /inputRef\.current\?\.focus\(\)/);
  assert.match(source, /Zeit unbekannt/);
  const jump = source.match(/function jumpToMessage\(id: number\) \{([\s\S]*?)\n {2}\}/)?.[1];
  assert.ok(jump);
  const events: unknown[] = [];
  const ctx = {
    id: 42,
    allowScroll: { current: true },
    document: {
      getElementById: (id: string) => {
        events.push(id);
        return {
          focus: (options: unknown) => events.push(options),
          scrollIntoView: (options: unknown) => events.push(options),
        };
      },
    },
  };
  vm.runInNewContext(jump, ctx);
  assert.equal(ctx.allowScroll.current, false);
  assert.equal(
    JSON.stringify(events),
    JSON.stringify(["leitstelle-message-42", { preventScroll: true }, { block: "nearest" }]),
  );
});

test("revocation clears visible private data and invalidates outstanding requests", () => {
  const body = source.match(
    /const denyRead = useCallback\(\(\) => \{([\s\S]*?)\n {2}\}, \[\]\);/,
  )?.[1];
  assert.ok(body);
  const state: Record<string, unknown> = {
    Connected: true,
    ReferenceStatus: "ID 13 kopiert",
    ShowLatest: true,
    Messages: [1],
    Text: "secret",
    Reply: 1,
    Retry: 1,
    Members: [2],
    OneTimeCode: "synthetic",
    MemberOpen: true,
    SearchOpen: true,
    Query: "private search",
    Match: 42,
  };
  const ctx = {
    accessEpoch: { current: 0 },
    cursor: { current: 13 },
    searching: { current: true },
    ...Object.fromEntries(
      Object.keys(state).map((key) => [
        `set${key}`,
        (value: unknown) => {
          state[key] = value;
        },
      ]),
    ),
  };
  vm.runInNewContext(body, ctx);
  assert.equal(ctx.accessEpoch.current, 1);
  assert.equal(ctx.cursor.current, null);
  assert.equal(state.Connected, false);
  assert.equal(state.ReferenceStatus, "");
  assert.equal(state.ShowLatest, false);
  assert.equal(state.Text, "");
  assert.equal(state.Reply, null);
  assert.equal(state.Retry, null);
  assert.equal(state.OneTimeCode, null);
  assert.equal(state.MemberOpen, false);
  assert.equal(state.SearchOpen, false);
  assert.equal(ctx.searching.current, false);
  assert.equal(state.Query, "");
  assert.equal(state.Match, null);
  assert.equal(JSON.stringify(state.Messages), "[]");
  assert.equal(JSON.stringify(state.Members), "[]");
  const guard = source.match(
    /if \((!mounted.current \|\| epoch !== accessEpoch.current)\) return;/,
  )?.[1];
  assert.ok(guard);
  assert.equal(
    vm.runInNewContext(guard, {
      mounted: { current: true },
      epoch: 0,
      accessEpoch: ctx.accessEpoch,
    }),
    true,
  );
  assert.equal(
    vm.runInNewContext(guard, {
      mounted: { current: true },
      epoch: 1,
      accessEpoch: ctx.accessEpoch,
    }),
    false,
  );
  assert.equal(
    (source.match(/if \(!mounted.current \|\| epoch !== accessEpoch.current\) return;/g) ?? [])
      .length,
    4,
  );
});
