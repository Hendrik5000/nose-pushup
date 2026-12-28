import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const read = (file: string) => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
test("empty performance coach offers editable starter tasks without sending immediately", () => {
  const ai = read("components/mira/SuperAiPage.tsx");
  const start = ai.indexOf('aria-label="Mit einer Aufgabe starten"');
  assert.ok(start > 0);
  const cards = ai.slice(start, ai.indexOf("export function SuperAiPage", start));
  for (const id of ["ideas", "draft", "explain"]) assert.ok(cards.includes(id));
  assert.match(cards, /setInput\(tool.prompt\)/);
  assert.doesNotMatch(cards, /void submit/);
});
test("the Mira composer keeps clear of the bottom safe area", () => {
  const css = read("ai-reference.css");
  assert.match(css, /padding-bottom: max\(1rem, calc\(env\(safe-area-inset-bottom\)/);
});
test("community keeps account outside a shrinking scroll region and wraps quick actions", () => {
  const css = read("community-reference.css");
  assert.match(css, /\.community-list-scroll\s*\{[^}]*min-height: 0;/);
  const nexus = read("components/chat/nexus-chat.css");
  assert.match(nexus, /\.nx-list \{[^}]*min-height: 0;[^}]*overflow-y: auto;/);
  assert.match(nexus, /\.nx-quick \{/);
  assert.match(css, /\[data-navigation-layout\] \.app-homebar \.homebar-link span/);
});

test("Mira keeps coach-chat view and exposes Nexus navigation", () => {
  assert.match(read("components/mira/SuperAiPage.tsx"), /view === "chat"\s*\?\s*"Mira-Chat"/);
  assert.match(read("components/TopNav.tsx"), /label: "Nexus Chat"/);
});
