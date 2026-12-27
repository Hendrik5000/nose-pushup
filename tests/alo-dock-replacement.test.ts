import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { replaceAloDockPin, ALO_DOCK_DEFAULTS } from "../src/lib/alo-dock.ts";

const pins = [...ALO_DOCK_DEFAULTS];
const allowed = new Set([...pins, "sports", "folder:1"]);
test("explicit replacement preserves all other slots and does not mutate prior pins", () => {
  const snapshot = [...pins];
  assert.deepEqual(replaceAloDockPin(pins, snapshot, "sports", "nexus", allowed), [
    "mira",
    "sports",
    "neonhain-city-drive",
    "settings",
  ]);
  assert.deepEqual(pins, snapshot);
  const withFolder = ["mira", "folder:1", "neonhain-city-drive", "settings"];
  assert.deepEqual(replaceAloDockPin(withFolder, withFolder, "sports", "folder:1", allowed), [
    "mira",
    "sports",
    "neonhain-city-drive",
    "settings",
  ]);
});
test("rejects stale snapshot, duplicates, unknown apps, existing pins, and underfilled layouts", () => {
  assert.equal(replaceAloDockPin(pins, [...pins].reverse(), "sports", "nexus", allowed), null);
  assert.equal(replaceAloDockPin(pins, pins, "unknown", "nexus", allowed), null);
  assert.equal(replaceAloDockPin(pins, pins, "mira", "nexus", allowed), null);
  assert.equal(replaceAloDockPin(pins, pins, "sports", "unknown", allowed), null);
  assert.equal(replaceAloDockPin(pins.slice(1), pins.slice(1), "sports", "nexus", allowed), null);
  const duplicate = ["mira", "mira", "nexus", "settings"];
  assert.equal(replaceAloDockPin(duplicate, duplicate, "sports", "nexus", allowed), null);
});
test("full slot stages a choice without writes, only confirmed replacement saves current layout", () => {
  const source = readFileSync("src/components/alo/AloMobileShell.tsx", "utf8");
  const place = source.slice(
    source.indexOf("function place("),
    source.indexOf("function confirmReplacement"),
  );
  const full = place.slice(
    place.indexOf("if (!pins.includes(id)"),
    place.indexOf("const next = placeInAloDock"),
  );
  assert.match(full, /setReplacement\(\{ userId, incoming: id, pins: \[\.\.\.pins\] \}\)/);
  assert.doesNotMatch(full, /save\(/);
  assert.match(source, /library && editing && replacement\?\.userId === userId/);
  assert.match(
    source,
    /if \(!next\) \{[\s\S]*?return;[\s\S]*?save\(\{ \.\.\.layout, pins: next \}/,
  );
  assert.match(source, /onClick=\{\(\) => confirmReplacement\(id\)\}/);
  assert.match(
    source,
    /aria-label="App-Suche zurücksetzen"\s*onClick=\{\(\) => \{[\s\S]*?updateFilter\(""\);[\s\S]*?searchInputRef\.current\?\.focus\(\)/,
  );
});
