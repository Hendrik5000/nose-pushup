import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (file: string) => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");

test("Mira has a Health Coach start action that prepares a draft without sending data", () => {
  const page = read("components/mira/SuperAiPage.tsx");
  const starters = page.slice(
    page.indexOf("function MiraStarterSuggestions"),
    page.indexOf("function formatDictationElapsed"),
  );
  assert.match(starters, /id: "health_coach"/);
  assert.match(starters, /onClick=\{\(\) => setInput\(tool.prompt\)\}/);
  assert.doesNotMatch(starters, /submit\(|send\(|putAlo\(|saveMiraGrants\(/);
  const tools = read("lib/super-ai-tools.ts");
  assert.match(tools, /id: "health_coach"[\s\S]*ausdrücklich freigegebene Daten/);
  assert.match(tools, /ändere und speichere nichts automatisch/);
  assert.match(tools, /id: "coach",[\s\S]*label: "Health Coach"/);
});

test("Old Coach route preserves its archive and gives a direct Mira entry", () => {
  const route = read("routes/_authenticated/coach.tsx");
  assert.match(route, /to="\/ai"[\s\S]*Health Coach direkt in Mira öffnen/);
  assert.match(route, /STORAGE_KEY = "coach-chat-v1"/);
  assert.match(route, /<SuperAiPage userId=\{user.id\}/);
});
