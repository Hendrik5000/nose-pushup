import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";

const source = readFileSync(
  new URL("../src/components/admin/LeitstelleChatPanel.tsx", import.meta.url),
  "utf8",
);
const body = source.match(
  /const refresh = useCallback\(async \(\) => \{([\s\S]*?)\n {2}\}, \[request, merge, denyRead\]\);/,
)?.[1];
assert.ok(body);
const executable = body.replace("const batch: LeitstelleChatMessage[] = [];", "const batch = [];");

function page(cursor: number, hasMore = true) {
  return { ok: true, messages: [{ id: cursor }], cursor, hasMore };
}
function harness(responses: unknown[], initial: number | null = null) {
  const calls: unknown[] = [];
  const batches: unknown[][] = [];
  const statuses: string[] = [];
  const state = {
    mounted: { current: true },
    accessEpoch: { current: 0 },
    refreshing: { current: false },
    cursor: { current: initial },
    denied: false,
    connected: false,
  };
  const ctx = {
    ...state,
    request: async ({ data }: { data: { after: number | null } }) => {
      calls.push(data.after);
      const response = responses.shift();
      return typeof response === "function" ? response(state) : response;
    },
    merge: (batch: unknown[]) => batches.push(Array.from(batch)),
    denyRead: () => {
      state.denied = true;
      state.connected = false;
      state.cursor.current = null;
      state.accessEpoch.current++;
    },
    setConnected: (value: boolean) => (state.connected = value),
    setStatus: (value: string) => statuses.push(value),
  };
  const refresh = vm.runInNewContext(`(async () => {${executable}})`, ctx);
  return { calls, batches, statuses, state, refresh };
}

test("long history loads at most five pages per refresh, then resumes from confirmed cursor", async () => {
  const h = harness([page(1), page(2), page(3), page(4), page(5), page(6, false)]);
  await h.refresh();
  assert.deepEqual(h.calls, [null, 1, 2, 3, 4]);
  assert.equal(h.state.cursor.current, 5);
  assert.equal(h.batches.length, 1);
  assert.equal(h.batches[0].length, 5);
  assert.match(h.statuses.at(-1)!, /Weitere Nachrichten/);
  await h.refresh();
  assert.deepEqual(h.calls, [null, 1, 2, 3, 4, 5]);
  assert.equal(h.state.cursor.current, 6);
  assert.equal(h.batches[1].length, 1);
  assert.match(h.statuses.at(-1)!, /privater Chat/);
});

test("repeated, empty-progress and unordered pages do not commit a partial batch", async () => {
  for (const bad of [
    page(2),
    { ok: true, messages: [], cursor: 2, hasMore: true },
    { ok: true, messages: [{ id: 4 }, { id: 3 }], cursor: 3, hasMore: false },
    { ...page(3), cursor: 9 },
  ]) {
    const h = harness([page(2), bad], 1);
    await h.refresh();
    assert.equal(h.batches.length, 0);
    assert.equal(h.state.cursor.current, 1);
    assert.equal(h.state.connected, false);
    assert.match(h.statuses.at(-1)!, /ungültig/);
    assert.equal(h.state.refreshing.current, false);
  }
});

test("revoked access or a late response never exposes a partially loaded batch", async () => {
  const revoked = harness([page(2), { ok: false, status: 403 }], 1);
  await revoked.refresh();
  assert.equal(revoked.batches.length, 0);
  assert.equal(revoked.state.denied, true);
  assert.equal(revoked.state.cursor.current, null);
  const late = harness(
    [
      page(2),
      (state: { accessEpoch: { current: number } }) => {
        state.accessEpoch.current++;
        return page(3, false);
      },
    ],
    1,
  );
  await late.refresh();
  assert.equal(late.batches.length, 0);
  assert.equal(late.state.cursor.current, 1);
});

test("empty successful page confirms connection without rendering an empty batch", async () => {
  const h = harness([{ ok: true, messages: [], cursor: 9, hasMore: false }], 9);
  await h.refresh();
  assert.equal(h.batches.length, 0);
  assert.equal(h.state.connected, true);
  assert.equal(h.state.cursor.current, 9);
});
