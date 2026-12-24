import assert from "node:assert/strict";
import test from "node:test";
import { readMiraUsage, recordMiraUsage } from "../src/lib/mira-usage";
import { readMiraActivity } from "../src/lib/mira-activity-log";

test("usage ignores malformed counts and future dates while preserving valid measured entries", () => {
  const values = new Map<string, string>();
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
      },
      dispatchEvent: () => undefined,
    },
  });
  try {
    const at = new Date(Date.now() - 1000).toISOString();
    const row = {
      provider: "Google",
      model: "gemini-4-hydrogen",
      count: 2,
      errors: 1,
      lastUsed: at,
    };
    values.set(
      "alo-mira-usage-v1:fixture",
      JSON.stringify([
        { ...row, extra: "unexpected-private-field" },
        { ...row, model: "invalid-count", count: "100" },
        { ...row, model: "invalid-errors", errors: 3 },
        { ...row, model: "fraction", count: 1.5 },
        { ...row, model: "future", lastUsed: new Date(Date.now() + 3600000).toISOString() },
        { ...row, model: "missing-date", lastUsed: null },
      ]),
    );
    assert.deepEqual(readMiraUsage("fixture"), [row]);
    recordMiraUsage({
      userId: "fixture",
      provider: "Google",
      model: "gemini-4-hydrogen",
      ok: true,
    });
    const read = readMiraUsage("fixture");
    assert.equal(read.length, 2);
    assert.equal(read.find((entry) => entry.kind === "text")?.count, 1);
    assert.equal(read.find((entry) => entry.kind === "text")?.errors, 0);
    assert.deepEqual(
      read.find((entry) => !entry.kind),
      row,
    );
    assert.ok(!values.get("alo-mira-usage-v1:fixture")?.includes("unexpected-private-field"));
    values.set(
      "alo-mira-activity-v1:fixture",
      JSON.stringify([
        { kind: "chat", label: "Future", at: new Date(Date.now() + 60000).toISOString() },
      ]),
    );
    assert.deepEqual(readMiraActivity("fixture"), []);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "window", descriptor);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
