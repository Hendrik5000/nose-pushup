import assert from "node:assert/strict";
import test from "node:test";
import { copyMiraText } from "../../../src/apps/mira/mira-copy.ts";

test("clipboard copy reports success only after the browser write resolves", async () => {
  const written: string[] = [];
  const result = await copyMiraText("Miras Antwort", {
    writeText: async (text) => {
      written.push(text);
    },
  });

  assert.equal(result, "copied");
  assert.deepEqual(written, ["Miras Antwort"]);
});

test("clipboard copy reports rejected and unavailable writes as failures", async () => {
  const denied = await copyMiraText("Miras Antwort", {
    writeText: async () => {
      throw new Error("clipboard permission denied");
    },
  });
  const unavailable = await copyMiraText("Miras Antwort");

  assert.equal(denied, "failed");
  assert.equal(unavailable, "failed");
});
