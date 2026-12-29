import assert from "node:assert/strict";
import test from "node:test";
import type { ChatMessage } from "../src/lib/alo-code/omniroute.ts";
import { agentTaskHistory } from "../src/lib/mira-agent/definitions.ts";

const scope = { choiceId: "shared", web: true, data: true, training: true };
const sensitive = "synthetic note: private training";
const prior = {
  scope,
  messages: [
    { role: "system", content: "previous rules" },
    { role: "user", content: "previous question" },
    { role: "tool", tool_call_id: "1", content: sensitive },
  ] as ChatMessage[],
  known: new Set(["https://example.test/previous"]),
};

test("a fresh task starts without previous private results or approved addresses", () => {
  const history = agentTaskHistory(prior, scope, "Was ist neu?");
  assert.deepEqual(history.messages, []);
  assert.equal(history.known.size, 0);
});

test("explicit continuation retains context only with identical grants and model", () => {
  const history = agentTaskHistory(prior, scope, "Mach weiter.");
  assert.deepEqual(history.messages, prior.messages.slice(1));
  assert.deepEqual(history.known, prior.known);
  assert.notEqual(history.known, prior.known);
  assert.deepEqual(agentTaskHistory(prior, scope, "Bitte mach weiter.").messages, history.messages);
  for (const next of [
    { ...scope, data: false },
    { ...scope, web: false },
    { ...scope, training: false },
    { ...scope, choiceId: "another-model" },
  ]) {
    const reset = agentTaskHistory(prior, next, "Mach weiter");
    assert.deepEqual(reset.messages, []);
    assert.equal(reset.known.size, 0);
  }
  assert.deepEqual(agentTaskHistory({ ...prior, scope: null }, scope, "Weiter").messages, []);
});
