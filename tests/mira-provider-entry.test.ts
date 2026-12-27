import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(
  new URL("../src/components/mira/SuperAiPage.tsx", import.meta.url),
  "utf8",
);

test("both compact chat headers expose an explicit setup action only without a provider", () => {
  const pattern =
    /\{activeProvider\s*\?\s*\([\s\S]*?Vorschau für die nächste Anfrage: [\s\S]*?\{activeProvider\.label\}[\s\S]*?\)\s*:\s*\(\s*<button[\s\S]*?type="button"[\s\S]*?aria-label="Kein KI-Anbieter für diese Anfrage verfügbar\. KI-Zugang einrichten"[\s\S]*?onClick=\{\(\) => setSettingsOpen\(true\)\}[\s\S]*?>\s*KI-Zugang einrichten\s*<\/button>\s*\)\}/g;
  assert.equal(Array.from(page.matchAll(pattern)).length, 2);
});

test("setup action uses existing screen without altering composer submissions or grants", () => {
  assert.match(page, /sketchLayout && settingsOpen \? \(\s*<MiraAiSettingsScreen/);
  assert.match(page, /providerNotice=\{missingProviderNotice\}/);
  assert.match(
    page,
    /aria-label="Nachricht senden"\s*disabled=\{loading \|\| \(!input\.trim\(\) && !attachments\.length\)\}/,
  );
  assert.match(
    page,
    /if \(!provider\) \{\s*setError\(describeMissingProvider\(sendProviders, requestedModel\)\);\s*setSettingsOpen\(true\);\s*return null;/,
  );
});
