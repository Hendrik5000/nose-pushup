import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync("src/components/chat/LocalChatShell.tsx", "utf8");

test("first-message invitation only appears for a confirmed empty current conversation", () => {
  assert.match(
    source,
    /conversationBatch\.owner === userId &&\s*sameNexusConversation\(conversationBatch\.target, active\)/,
  );
  assert.match(
    source,
    /conversationUnavailable\.owner === userId &&\s*sameNexusConversation\(conversationUnavailable\.target, active\)/,
  );
  assert.match(
    source,
    /conversationFailed\s*\? "Nachrichten konnten nicht geladen werden\."\s*:\s*conversationReady\s*\? "Schreib die erste Nachricht\."\s*:\s*"Nachrichten werden geladen …"/,
  );
});

test("rejected and thrown message reads set account- and target-scoped error after stale-request check", () => {
  assert.match(source, /await loadMessages\(uid, t\)\.catch\(/);
  const begin = source.indexOf("const request = ++messageRequest.current;");
  const guard = source.indexOf("!canApplyNexusConversation", begin);
  const denied = source.indexOf("setConversationUnavailable({ owner: uid, target: t })", guard);
  const success = source.indexOf("setConversationBatch({ ...batch, ...current })", denied);
  assert.ok(begin < guard && guard < denied && denied < success);
  assert.match(source, /onClick=\{\(\) => void refresh\(userId, active\)\}/);
});

test("visible status handles confirmed empty, delayed previous account and failed different conversation", () => {
  const ready = source.match(/const conversationReady =([\s\S]*?);/)?.[1];
  const failed = source.match(/const conversationFailed =([\s\S]*?);/)?.[1];
  const label = source.match(/<p role="status" aria-live="polite">\s*\{([\s\S]*?)\}\s*<\/p>/)?.[1];
  assert.ok(ready && failed && label);
  const same = (a: { kind: string; id: string } | null, b: { kind: string; id: string } | null) =>
    Boolean(a && b && a.id === b.id && a.kind === b.kind);
  // Evaluate the exact pure scoped expressions from the checked-in component.
  const evaluate = (
    conversationBatch: unknown,
    conversationUnavailable: unknown,
    userId: string,
    active: unknown,
    sameNexusConversation: typeof same,
  ) =>
    runInNewContext(
      "const conversationReady =" + ready + "; const conversationFailed =" + failed + "; " + label,
      { conversationBatch, conversationUnavailable, userId, active, sameNexusConversation },
      { timeout: 100 },
    );
  const dm = { kind: "dm", id: "target" };
  const other = { kind: "dm", id: "other" };
  const batch = { owner: "owner", target: dm };
  const err = { owner: "owner", target: dm };
  assert.equal(evaluate(null, null, "owner", dm, same), "Nachrichten werden geladen …");
  assert.equal(evaluate(batch, null, "owner", dm, same), "Schreib die erste Nachricht.");
  assert.equal(evaluate(batch, null, "other-account", dm, same), "Nachrichten werden geladen …");
  assert.equal(evaluate(batch, null, "owner", other, same), "Nachrichten werden geladen …");
  assert.equal(evaluate(null, err, "owner", dm, same), "Nachrichten konnten nicht geladen werden.");
  assert.equal(evaluate(null, err, "other-account", dm, same), "Nachrichten werden geladen …");
  assert.equal(evaluate(null, err, "owner", other, same), "Nachrichten werden geladen …");
  assert.equal(
    evaluate(null, err, "owner", null, same),
    "Öffne einen Raum oder eine Direktnachricht.",
  );
});
