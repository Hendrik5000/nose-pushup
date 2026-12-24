import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ALO_DOCK_KEY,
  ALO_DOCK_DEFAULTS,
  aloDockLibraryAfterIndex,
  sanitizeAloDock,
  readAloDock,
  placeInAloDock,
} from "../src/lib/alo-dock";

const ids = new Set([
  "mira",
  "nexus",
  "dashboard",
  "training",
  "health",
  "neonhain-city-drive",
  "settings",
]);
test("dock removes duplicates and unknown routes, and retains an intentionally empty dock", () => {
  assert.deepEqual(sanitizeAloDock(["health", "health", "fake", 5, "mira"], ids), [
    "health",
    "mira",
  ]);
  assert.deepEqual(readAloDock({ getItem: () => "[]" }, ids), []);
  assert.deepEqual(readAloDock({ getItem: () => "invalid" }, ids), [
    "mira",
    "nexus",
    "neonhain-city-drive",
    "settings",
  ]);
});
test("dock pins, reorders, and does not silently replace an existing app when full", () => {
  assert.deepEqual(placeInAloDock(["mira"], "health", 3, ids), ["mira", "health"]);
  assert.deepEqual(placeInAloDock(["mira", "nexus", "health"], "mira", 2, ids), [
    "nexus",
    "health",
    "mira",
  ]);
  assert.deepEqual(placeInAloDock(["mira", "nexus", "health"], "health", 0, ids), [
    "health",
    "mira",
    "nexus",
  ]);
  assert.deepEqual(placeInAloDock(["mira", "nexus", "dashboard", "training"], "health", 2, ids), [
    "mira",
    "nexus",
    "dashboard",
    "training",
  ]);
  assert.deepEqual(
    readAloDock({ getItem: (key) => (key === ALO_DOCK_KEY ? '["health"]' : null) }, ids),
    ["health"],
  );
});

test("the standard dock shows Apps after Neonhain while custom layouts keep their order", () => {
  const pins = readAloDock(null, ids);
  assert.deepEqual(pins, [...ALO_DOCK_DEFAULTS]);
  const visible = [...pins];
  visible.splice(aloDockLibraryAfterIndex(pins) + 1, 0, "apps");
  assert.deepEqual(visible, ["mira", "nexus", "neonhain-city-drive", "apps", "settings"]);
  assert.equal(aloDockLibraryAfterIndex(["nexus", "mira", "health"]), 0);
  assert.equal(aloDockLibraryAfterIndex([]), 0);
});

test("shell opens the protected Neonhain game directly and offers explicit standard reset", () => {
  const shell = readFileSync("src/components/alo/AloMobileShell.tsx", "utf8");
  assert.match(shell, /id: "neonhain-city-drive",\s+label: "Neonhain"/);
  assert.match(shell, /href: "\/games\?game=neonhain-city-drive"/);
  assert.match(shell, /i === aloDockLibraryAfterIndex\(pins\) && libraryLink/);
  assert.match(
    shell,
    /sanitizeAloDockLayout\(\{ \.\.\.layout, pins: \[\.\.\.ALO_DOCK_DEFAULTS\] \}, allowed\)/,
  );
  assert.match(shell, /Standard-Dock wiederherstellen/);
  assert.match(shell, /Deine Ordner bleiben erhalten/);
});
