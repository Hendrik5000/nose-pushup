import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync("src/components/mira/SuperAiPage.tsx", "utf8");
const picker = readFileSync("src/components/mira/MiraAppTemplatePicker.tsx", "utf8");

test("Mira prioritizes custom app and game ideas; templates remain optional", () => {
  const starts = page.slice(
    page.indexOf("function MiraStarterSuggestions"),
    page.indexOf("function formatDictationElapsed"),
  );
  assert.match(starts, /<MiraAppTemplatePicker onChoose=\{setInput\}/);
  const composer = page.slice(
    page.indexOf("const renderComposerTools"),
    page.indexOf("const renderMarketplaceDraft"),
  );
  assert.match(composer, /<MiraAppTemplatePicker/);
  assert.match(composer, /insertComposerTool\(prompt\)/);
  assert.match(picker, /id: "checklist"[\s\S]*id: "log"[\s\S]*id: "timer"[\s\S]*id: "quiz"/);
  assert.match(picker, /Deine Idee/);
  assert.match(picker, /Auftrag in Mira übernehmen/);
  assert.match(picker, /<details[\s\S]*Einfache Beispiele und Offline-Vorlagen/);
  assert.match(picker, /onChoose\(prompt\)/);
  assert.doesNotMatch(picker, /installMiraPersonalApp|publishMarketplaceApp|send\(/);
});

test("Plus menu avoids duplicate templates and keeps the optional examples compact", () => {
  const tools = page.slice(
    page.indexOf("function MiraComposerTools("),
    page.indexOf("function ", page.indexOf("function MiraComposerTools(") + 10),
  );
  assert.match(tools, /const template = inPanel \? undefined : templates\[value\]/);
  assert.match(tools, /\{!inPanel && \(\s+<optgroup label="App-Vorlagen/);
  assert.match(tools, /<option value="app-checklist">/);
  assert.match(picker, /compact\s*\? "flex min-h-11 min-w-0 items-center/);
  assert.match(picker, /Einfache Beispiele und Offline-Vorlagen/);
  assert.match(picker, /Ohne KI-Anbieter nutzbar/);
  assert.match(picker, /Aktiver KI-Anbieter nötig/);
});
