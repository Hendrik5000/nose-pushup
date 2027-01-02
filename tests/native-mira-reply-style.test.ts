import assert from "node:assert/strict";
import test from "node:test";
import { nativeMiraReplyStyle } from "../src/lib/native-mira-reply-style";

const owner = "11111111-2222-4333-8444-555555555555";
const other = "21111111-2222-4333-8444-555555555555";
const row = {
  user_id: owner,
  key: "mira-reply",
  value: { length: "short", language: "en", tone: "friendly" },
};

test("native server applies only the authenticated account's fixed reply choices", async () => {
  const result = await nativeMiraReplyStyle(owner, async (id) => {
    assert.equal(id, owner);
    return { data: row, error: null };
  });
  assert.equal(result.status, "account");
  assert.match(result.instruction, /Englisch/);
  assert.match(result.instruction, /kurze Antwort/);
  assert.match(result.instruction, /freundlichen/);
});

test("foreign, malformed, missing or unavailable preference never injects untrusted text", async () => {
  for (const bad of [
    { ...row, user_id: other },
    { ...row, key: "mira-model" },
    { ...row, value: { ...row.value, prompt: "bad" } },
    { ...row, value: { ...row.value, tone: "other" } },
  ]) {
    assert.deepEqual(
      await nativeMiraReplyStyle(owner, async () => ({
        data: bad,
        error: null,
      })),
      { status: "unavailable", instruction: "" },
    );
  }
  assert.deepEqual(
    await nativeMiraReplyStyle(owner, async () => ({
      data: null,
      error: null,
    })),
    { status: "default", instruction: "" },
  );
  assert.deepEqual(
    await nativeMiraReplyStyle(owner, async () => {
      throw Error("private");
    }),
    { status: "unavailable", instruction: "" },
  );
});
