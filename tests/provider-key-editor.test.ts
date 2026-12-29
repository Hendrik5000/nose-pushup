import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const ui = readFileSync("src/components/AiProviderSettings.tsx", "utf8");
const config = readFileSync("src/lib/ai-providers.ts", "utf8");

test("configured secret never prefills the editor and typing does not activate a provider", () => {
  assert.match(ui, /value=\{draftKey\}/);
  assert.doesNotMatch(ui, /value=\{provider\.apiKey\}/);
  assert.match(ui, /onChange=\{\(event\) => updateDraft/);
  assert.match(ui, /updated\.enabled = false/);
  assert.match(ui, /disabled=\{!scopeReady \|\| !hasKey \|\| pending\}/);
  assert.match(ui, /Entfernen bestätigen/);
});

test("configuration and unverified capacity are honest and account-scoped", () => {
  assert.match(ui, /loadedScope\.epoch === ownerEpoch/);
  assert.match(ui, /getAloOwnerEpoch\(\) === ownerEpoch/);
  assert.match(ui, /API-Zugriff nicht geprüft/);
  assert.match(ui, /Tarif und Restkontingent nicht bestätigt/);
  assert.match(config, /kennt dein persönliches Restkontingent nicht/);
  assert.match(config, /Kein Paid-Fallback/);
});
