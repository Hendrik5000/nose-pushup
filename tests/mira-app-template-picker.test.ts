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
