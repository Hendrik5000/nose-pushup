import test from "node:test";
import assert from "node:assert/strict";
import { drainMemoryDeletes, queueMemoryDelete } from "../src/lib/mira-memory-delete-queue.ts";

function storage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
}

test("explicit offline delete survives failure and clears only after owner acknowledgment", async () => {
  const s = storage();
  assert.ok(queueMemoryDelete("a", ["old"], "clear-1", s));
  assert.ok(queueMemoryDelete("b", ["other"], null, s));
  const calls: unknown[] = [];
  assert.equal(
    await drainMemoryDeletes(
      "a",
      () => true,
      s,
      async (ids, clear) => {
        calls.push([ids, clear]);
        return false;
      },
    ),
    false,
  );
  assert.equal(s.values.size, 2);
  assert.equal(
    await drainMemoryDeletes(
      "a",
      () => true,
      s,
      async (ids, clear) => {
        calls.push([ids, clear]);
        return true;
      },
    ),
    true,
  );
  assert.deepEqual(calls, [
    [["old"], "clear-1"],
    [["old"], "clear-1"],
  ]);
  assert.equal(s.values.size, 1);
});
test("stale account response and new queued deletion are not acknowledged by an older request", async () => {
  const s = storage();
  assert.ok(queueMemoryDelete("a", ["old"], null, s));
  let current = true;
  assert.equal(
    await drainMemoryDeletes(
      "a",
      () => current,
      s,
      async () => {
        current = false;
        return true;
      },
    ),
    false,
  );
  current = true;
  assert.equal(
    await drainMemoryDeletes(
      "a",
      () => current,
      s,
      async () => {
        queueMemoryDelete("a", ["new"], null, s);
        return true;
      },
    ),
    false,
  );
  assert.ok([...s.values.values()][0].includes("new"));
  assert.equal(
    await drainMemoryDeletes(
      "a",
      () => current,
      s,
      async (ids) => {
        assert.deepEqual(ids, ["old", "new"]);
        return true;
      },
    ),
    true,
  );
});
