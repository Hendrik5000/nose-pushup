import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";

const source = readFileSync(
  new URL("../src/components/admin/AloLeitstellePanel.tsx", import.meta.url),
  "utf8",
);
const effect = source.match(
  /useEffect\(\(\) => \{\n {4}let active = true;([\s\S]*?)\n {2}\}, \[document, userId, chatRetry\]\);/,
)?.[1];
assert.ok(effect);

function harness(document: string | null, result: Promise<{ available: unknown }>) {
  const values = { available: true, check: "ready", calls: 0 };
  const ctx = {
    document,
    setChatAvailable: (value: boolean) => {
      values.available = value;
    },
    setChatCheck: (value: string) => {
      values.check = value;
    },
    getLeitstelleChatAvailability: () => {
      values.calls++;
      return result;
    },
  };
  const cleanup = vm.runInNewContext(`(() => {let active=true;${effect}})()`, ctx);
  return { values, cleanup };
}
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

test("checking, unavailable, true and malformed or failed results are distinct", async () => {
  for (const [result, check, available] of [
    [{ available: true }, "ready", true],
    [{ available: false }, "unavailable", false],
    [{ available: "true" }, "error", false],
  ] as const) {
    const h = harness("document", Promise.resolve(result));
    assert.deepEqual(h.values, { available: false, check: "checking", calls: 1 });
    await settle();
    assert.deepEqual(h.values, { available, check, calls: 1 });
  }
  const rejected = harness("document", Promise.reject(new Error("network")));
  await settle();
  assert.deepEqual(rejected.values, { available: false, check: "error", calls: 1 });
  const closed = harness(null, Promise.resolve({ available: true }));
  await settle();
  assert.deepEqual(closed.values, { available: false, check: "checking", calls: 0 });
});
test("stale results after close or account change never restore chat availability", async () => {
  let resolve!: (v: { available: boolean }) => void;
  const h = harness(
    "document",
    new Promise((r) => {
      resolve = r;
    }),
  );
  h.cleanup();
  resolve({ available: true });
  await settle();
  assert.deepEqual(h.values, { available: false, check: "checking", calls: 1 });
});
test("private modal state remounts on account changes and retry stays explicit", () => {
  assert.match(source, /<AccountLeitstellePanel key=\{props.userId\}/);
  assert.match(source, /role="status"/);
  assert.match(source, /chatCheck === "unavailable"/);
  assert.match(source, /onClick=\{\(\) => setChatRetry\(\(value\) => value \+ 1\)\}/);
  assert.match(source, /\{chatAvailable && \(/);
});
