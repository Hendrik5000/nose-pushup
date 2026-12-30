import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { stripTypeScriptTypes } from "node:module";
import { runInNewContext } from "node:vm";

const manifest = JSON.parse(readFileSync("src/lib/alo-web-manifest.json", "utf8"));
const lib = readFileSync("src/lib/alo-launcher-shortcuts.ts", "utf8");
const code = lib.replace(/^import[^;]+;\s*/, "").replace(/export /g, "");
const api = runInNewContext(
  stripTypeScriptTypes(code) +
    "\n({ safeLauncherShortcutIds, aloManifestForCookie, launcherShortcutCookie })",
  { manifestBase: manifest },
);
const normalized = (ids: string) => Array.from(api.safeLauncherShortcutIds(ids));

test("football shortcut migrates once to Alo Sports without duplicate entries", () => {
  assert.deepEqual(normalized("training,football,sports,nexus"), ["training", "sports", "nexus"]);
  assert.deepEqual(normalized("football"), ["sports"]);
  assert.deepEqual(normalized("none"), []);
  assert.deepEqual(normalized("football,mira,marketplace,browser,health"), [
    "sports",
    "mira",
    "marketplace",
    "browser",
  ]);
});

test("manifest has only the consolidated Sports shortcut and cookie order is preserved", () => {
  assert.equal(manifest.shortcuts.filter((s: { url: string }) => s.url === "/football").length, 0);
  const old = api.aloManifestForCookie("alo_launcher_shortcuts_v1=nexus,football,sports");
  assert.deepEqual(
    Array.from(old.shortcuts, (s: { url: string }) => s.url),
    ["/chat", "/sports"],
  );
  assert.match(api.launcherShortcutCookie(["football"], true), /alo_launcher_shortcuts_v1=sports;/);
});

test("selector displays remaining places and disables only unselected entries at the limit", () => {
  const ui = readFileSync("src/components/settings/AndroidLauncherShortcuts.tsx", "utf8");
  assert.match(ui, /\$\{picked.length\} von \$\{ALO_LAUNCHER_SHORTCUT_LIMIT\} Plätzen belegt/);
  assert.match(
    ui,
    /disabled=\{!picked.includes\(id\) && picked.length >= ALO_LAUNCHER_SHORTCUT_LIMIT\}/,
  );
  assert.match(ui, /accent-\[var\(--foreground\)\]/);
  assert.match(ui, /Auswahl konnte nicht gespeichert werden/);
});
