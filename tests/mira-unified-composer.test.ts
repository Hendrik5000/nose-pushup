import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync("src/components/mira/SuperAiPage.tsx", "utf8");
const picker = readFileSync("src/components/mira/MiraAttachments.tsx", "utf8");
const styles = readFileSync("src/alo-mobile-shell.css", "utf8");

test("standalone Mira moves tools behind one accessible Plus disclosure, speaking stays in the row", () => {
  assert.equal((page.match(/renderTools=\{/g) ?? []).length, 2);
  assert.match(page, /renderComposerTools\(close, true\)/);
  assert.match(page, /showModel && composerModelPicker/);
  assert.match(page, /inPanel \? "Auswählen" : "Werkzeug wählen"/);
  assert.match(page, /onComplete=\{close\}/);
  assert.equal((page.match(/<MiraVoiceButton\b/g) ?? []).length, 2);
  assert.equal((page.match(/onStart=\{talkToMira\}/g) ?? []).length, 2);
  assert.match(
    page,
    /const talkToMira = \(\) => \{[\s\S]{0,260}?openMiraVoice\(userId, activeId, answerByVoice\);\s*startVoiceConversation\(\);/,
  );
  assert.doesNotMatch(page, /Freisprechen mit Mira|Freisprechgespräch mit Mira öffnen/);
  assert.match(picker, /"Anhänge und Werkzeuge öffnen" : "Foto oder Datei hinzufügen"/);
  assert.match(picker, /<Plus aria-hidden="true"/);
  assert.match(picker, /renderTools\?\.\(closeMenu\)/);
  assert.match(picker, /event.key === "Escape"[\s\S]*?closeMenu\(\)/);
});

test("only the unified Mira row allows the input to shrink between 44px actions", () => {
  assert.match(styles, /form\.alo-mira-capsule-composer:has\(> \.alo-mira-unified-picker\)/);
  assert.match(styles, /flex-wrap: nowrap !important;[\s\S]*?min-width: 0 !important;/);
  assert.equal((page.match(/onClick=\{startInlineDictation\}/g) ?? []).length, 2);
  assert.equal((page.match(/aria-label="Nachricht senden"/g) ?? []).length, 2);
});
