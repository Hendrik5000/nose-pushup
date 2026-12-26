import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { confirmedLeitstelleSend } from "../src/lib/leitstelle-chat-confirmation.ts";

const draft = { text: "Bitte PR prüfen", replyTo: 4 };
const message = {
  id: 5,
  member: "acct-1",
  sender: "Test",
  senderType: "account",
  ...draft,
  created: 1760000000000,
};
const ack = { ok: true, duplicate: false, message };

test("only matching persisted account acknowledgement clears the pending draft, including a retry", () => {
  assert.deepEqual(confirmedLeitstelleSend(ack, draft), message);
  assert.deepEqual(confirmedLeitstelleSend({ ...ack, duplicate: true }, draft), message);
  const root = { ...draft, replyTo: null };
  assert.ok(confirmedLeitstelleSend({ ...ack, message: { ...message, replyTo: null } }, root));
});
test("invalid or mismatched acknowledgements cannot masquerade as delivery", () => {
  for (const patch of [
    { id: 0 },
    { id: 4 },
    { id: NaN },
    { senderType: "code" },
    { text: "anderer Text" },
    { replyTo: null },
    { member: "" },
    { sender: "" },
    { created: Infinity },
  ]) {
    assert.equal(
      confirmedLeitstelleSend({ ...ack, message: { ...message, ...patch } }, draft),
      null,
    );
  }
  for (const bad of [
    null,
    {},
    { ...ack, ok: false },
    { ...ack, duplicate: "false" },
    { ...ack, message: null },
  ])
    assert.equal(confirmedLeitstelleSend(bad, draft), null);
});
test("the actual panel retains the exact retry draft until validated acknowledgement", () => {
  const source = readFileSync(
    new URL("../src/components/admin/LeitstelleChatPanel.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /const draft = retry \?\?/);
  assert.match(source, /setRetry\(draft\)/);
  assert.match(
    source,
    /confirmedLeitstelleSend\(result, draft\);[\s\S]*?if \(!confirmed\) \{[\s\S]*?return;[\s\S]*?merge\(\[confirmed\]\);[\s\S]*?setRetry\(null\)/,
  );
});
