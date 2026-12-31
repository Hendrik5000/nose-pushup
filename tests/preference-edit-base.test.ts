import assert from "node:assert/strict";
import test from "node:test";
import { preferenceBaseAfterOwnWrite, preferenceEditBase } from "../src/lib/preference-edit-base";

test("ordinary edits never rebase an unresolved offline choice onto a fetched version", () => {
  assert.equal(preferenceEditBase(null, 2), 2);
  assert.equal(preferenceEditBase({ baseRevision: 1 }, 2), 1);
  assert.equal(preferenceEditBase({ baseRevision: null }, 4), null);
  assert.equal(preferenceEditBase({ baseRevision: 0 }, 4), 0);
  assert.equal(preferenceEditBase({ baseRevision: 1 }, 4, true), 4);
});

test("an acknowledged write rebases only edits derived from the same original version", () => {
  assert.equal(preferenceBaseAfterOwnWrite(1, { baseRevision: 1 }, 1, 2), 2);
  assert.equal(preferenceBaseAfterOwnWrite(3, { baseRevision: 1 }, 1, 2), 3);
  assert.equal(preferenceBaseAfterOwnWrite(null, { baseRevision: null }, 0, 1), 1);
  assert.equal(preferenceBaseAfterOwnWrite(0, null, 0, 1), 1);
  assert.equal(preferenceBaseAfterOwnWrite(8, null, 0, 1), 8);
});
