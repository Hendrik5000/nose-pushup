import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";

const source = readFileSync(
  new URL("../src/components/admin/AloLeitstellePanel.tsx", import.meta.url),
  "utf8",
);
const handler = source.match(
  /const selectSection = \(section: "plan" \| "chat" \| "mail"\) => \{([\s\S]*?)\n {2}\};/,
)?.[1];
assert.ok(handler);

function harness(chatAvailable: boolean, canAccessAgentMail: boolean) {
  const state = { chat: false, mail: false };
  const ctx = {
    chatAvailable,
    canAccessAgentMail,
    setChatOpen: (value: boolean) => (state.chat = value),
    setAgentMailOpen: (value: boolean) => (state.mail = value),
  };
  const select = vm.runInNewContext(`(section => {${handler}})`, ctx);
  return { state, select };
}

test("explicit navigation selects one section; clicking the active section does not toggle it", () => {
  const h = harness(true, true);
  h.select("chat");
  assert.deepEqual(h.state, { chat: true, mail: false });
  h.select("chat");
  assert.deepEqual(h.state, { chat: true, mail: false });
  h.select("mail");
  assert.deepEqual(h.state, { chat: false, mail: true });
  h.select("plan");
  assert.deepEqual(h.state, { chat: false, mail: false });
});

test("unavailable chat and owner mail cannot be selected by navigation", () => {
  const h = harness(false, false);
  h.select("chat");
  h.select("mail");
  assert.deepEqual(h.state, { chat: false, mail: false });
  const delegated = harness(true, false);
  delegated.select("chat");
  delegated.select("mail");
  assert.deepEqual(delegated.state, { chat: true, mail: false });
});

test("bottom bar has clear labels and selected states; access checks and mounted plan remain", () => {
  const nav = source.match(/<nav[\s\S]*?<\/nav>/)?.[0];
  assert.ok(nav);
  assert.match(nav, /aria-label="Leitstellenbereiche"/);
  assert.match(nav, /env\(safe-area-inset-bottom\)/);
  assert.match(nav, /aria-pressed=\{showPlan\}[\s\S]*?>\s*Plan\s*<\/button>/);
  assert.match(
    nav,
    /\{chatAvailable && \([\s\S]*?aria-pressed=\{showChat\}[\s\S]*?>\s*Chat\s*<\/button>/,
  );
  assert.match(
    nav,
    /\{canAccessAgentMail && \([\s\S]*?aria-pressed=\{showAgentMail\}[\s\S]*?>\s*Postfach\s*<\/button>/,
  );
  assert.doesNotMatch(source, /Zum Plan/);
  assert.match(source, /if \(!chatAvailable\) setChatOpen\(false\)/);
  assert.match(source, /if \(!canAccessAgentMail\) setAgentMailOpen\(false\)/);
  assert.match(
    source,
    /srcDoc=\{document\}[\s\S]*?hidden=\{showAgentMail \|\| \(chatAvailable && chatOpen\)\}/,
  );
  assert.match(
    source,
    /\{chatAvailable && chatOpen && \([\s\S]*?<LeitstelleChatPanel key=\{userId\}/,
  );
  assert.match(source, /\{showAgentMail && \([\s\S]*?<StudioInbox key=\{userId\}/);
});
