import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_TOOL_FAVORITES,
  normalizeToolFavorites,
  nextToolFavorites,
} from "../src/lib/tool-favorites";

test("only six real tools can be pinned, unknown/admin IDs and duplicates are rejected", () => {
  assert.deepEqual(normalizeToolFavorites(["max", "max", "darts", "unknown", "pdf"]), [
    "max",
    "pdf",
  ]);
  assert.deepEqual(normalizeToolFavorites({ max: true }), []);
  const six = ["max", "pdf", "body", "qr", "study", "food"];
  assert.equal(MAX_TOOL_FAVORITES, six.length);
  assert.throws(() => nextToolFavorites(six, "warmup"), /sechs/);
  assert.throws(() => nextToolFavorites(six, "darts"), /Unbekannt/);
  assert.deepEqual(nextToolFavorites(six, "body"), ["max", "pdf", "qr", "study", "food"]);
  assert.deepEqual(nextToolFavorites(["max"], "pdf"), ["max", "pdf"]);
});
