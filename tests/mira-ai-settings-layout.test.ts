import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (file: string) => readFileSync(file, "utf8");

test("standalone Mira settings put usable credentials in their own viewport", () => {
  const page = read("src/components/mira/SuperAiPage.tsx");
  const screen = read("src/components/mira/MiraAiSettingsScreen.tsx");
  const settings = read("src/components/AiProviderSettings.tsx");
  const css = read("src/components/ai-provider-settings.css");
  assert.match(page, /sketchLayout && settingsOpen \? \(\s*<MiraAiSettingsScreen/);
  assert.match(screen, /<div className="alo-mira-settings-scroll">/);
  assert.match(css, /\.alo-mira-settings-scroll \{[^}]*overflow-y: auto/);
  assert.match(settings, /type="password"\s+autoComplete="off"/);
  assert.match(settings, /Speicher|Arbeitsspeicher/);
  assert.match(
    settings,
    /<details className="alo-provider-disclosure">[\s\S]*?Schlüssel, Datenschutz & Kosten/,
  );
  assert.doesNotMatch(settings, /<details[^>]+\bopen\b/);
});
