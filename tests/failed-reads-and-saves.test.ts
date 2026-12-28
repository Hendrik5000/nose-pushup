import assert from "node:assert/strict";
import test from "node:test";
import { readCaliSets, storeCaliSets, type CaliSet } from "../src/lib/cali-session";
import { describeFailure, ServerUnreachable } from "../src/lib/failure-text";
import { rowsOrThrow } from "../src/lib/page-data";
import { fetchServerFn } from "../src/lib/server-fn-fetch";

function memory(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

const NOW = Date.parse("2026-12-28T12:00:00Z");
const set = (minutesAgo: number, count = 12): CaliSet => ({
  id: `set-${minutesAgo}`,
  count,
  rpe: 6,
  createdAt: new Date(NOW - minutesAgo * 60_000).toISOString(),
});

test("open Calisthenics sets come back for the same account and skill only", () => {
  const storage = memory();
  const sets = [set(20), set(10)];
  storeCaliSets(storage, "alex", "lean", sets);
  assert.deepEqual(readCaliSets(storage, "alex", "lean", NOW), sets);
  assert.deepEqual(readCaliSets(storage, "mia", "lean", NOW), []);
  assert.deepEqual(readCaliSets(storage, "alex", "tuck", NOW), []);

  storeCaliSets(storage, "alex", "lean", []);
  assert.equal(storage.values.size, 0);
});

test("sets of a session that is long over and damaged entries are not offered", () => {
  const storage = memory();
  storeCaliSets(storage, "alex", "lean", [set(7 * 60)]);
  assert.deepEqual(readCaliSets(storage, "alex", "lean", NOW), []);
  for (const broken of ["{", "null", '[{"id":"a"}]', '[{"id":"a","count":-1,"rpe":5}]'])
    assert.deepEqual(
      readCaliSets(memory({ "np-cali-session:alex:lean": broken }), "alex", "lean", NOW),
      [],
    );
});

test("a failed read cannot pass for an empty account", () => {
  assert.deepEqual(rowsOrThrow({ data: [1], error: null }), [1]);
  assert.equal(rowsOrThrow({ data: null, error: null }), null);
  assert.throws(() => rowsOrThrow({ data: null, error: new Error("upstream") }), /upstream/);
});

test("people read Alo's own words, never what server, browser or database report", () => {
  const fallback = "Der Club konnte nicht gesucht werden.";
  assert.equal(describeFailure(new Error("Ungültiger Code"), fallback), "Ungültiger Code");
  for (const technical of [
    "Failed to fetch",
    "TypeError: Load failed",
    '{"message":"boom"}',
    "<!doctype html><title>500</title>",
    'new row violates row-level security policy for table "battles"',
    "canceling statement due to statement timeout",
    "",
  ])
    assert.equal(describeFailure(new Error(technical), fallback), fallback, technical);
  assert.equal(describeFailure("text", fallback), fallback);
  assert.match(describeFailure(new Error("Unauthorized: Invalid token"), fallback), /neu an\.$/);
  assert.match(describeFailure(new ServerUnreachable(), fallback), /^Alo ist gerade nicht/);
});

async function answerWith(answer: () => Response | Promise<Response>, init?: RequestInit) {
  const original = globalThis.fetch;
  globalThis.fetch = async () => answer();
  try {
    return await fetchServerFn("https://alo.example/_serverFn/x", init);
  } finally {
    globalThis.fetch = original;
  }
}

test("server functions pass on their own answers, errors included", async () => {
  const own = { headers: { "x-tss-serialized": "true" }, status: 500 };
  assert.equal((await answerWith(() => new Response("{}", own))).status, 500);
  assert.equal((await answerWith(() => new Response("{}"))).status, 200);
  const missing = () => Response.json({ isNotFound: true }, { status: 404 });
  assert.deepEqual(await (await answerWith(missing)).json(), { isNotFound: true });
});

test("a crashed or missing server is an error, not an answer", async () => {
  for (const answer of [
    () => Response.json({ message: "upstream error" }, { status: 500 }),
    () => new Response("<!doctype html>", { status: 502 }),
    () => Response.json({ message: "no route" }, { status: 404 }),
    () => Promise.reject(new TypeError("Failed to fetch")),
  ])
    await assert.rejects(answerWith(answer), ServerUnreachable);

  // Stopped on purpose: the caller has to recognise its own abort.
  const stopped = new DOMException("Aborted", "AbortError");
  await assert.rejects(
    answerWith(() => Promise.reject(stopped), { signal: AbortSignal.abort() }),
    { name: "AbortError" },
  );
});
