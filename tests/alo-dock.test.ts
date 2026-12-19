import { test } from "node:test";
import assert from "node:assert/strict";
import { ALO_DOCK_KEY, sanitizeAloDock, readAloDock, placeInAloDock } from "../src/lib/alo-dock";

const ids = new Set(["mira", "nexus", "dashboard", "training", "health"]);
test("dock removes duplicates and unknown routes, and retains an intentionally empty dock", () => {
  assert.deepEqual(sanitizeAloDock(["health", "health", "fake", 5, "mira"], ids), [
    "health",
    "mira",
  ]);
  assert.deepEqual(readAloDock({ getItem: () => "[]" }, ids), []);
  assert.deepEqual(readAloDock({ getItem: () => "invalid" }, ids), [
    "mira",
    "nexus",
    "dashboard",
    "training",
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
