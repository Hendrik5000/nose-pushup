import { test } from "node:test";
import assert from "node:assert/strict";
import {
  shouldSimplifyEffects,
  normalizeA11yPrefs,
  a11yDataAttributes,
} from "../src/lib/alo-preferences";
import { navigationDirection } from "../src/lib/alo-page-transition";
test("Motion preference backfills old values and ignores unknown input", () => {
  for (const motion of ["dynamic", "subtle", "reduced"])
    assert.equal(a11yDataAttributes(normalizeA11yPrefs({ motion }))["data-alo-motion"], motion);
  for (const motion of ["system", null, {}, "other"])
    assert.deepEqual(a11yDataAttributes(normalizeA11yPrefs({ motion })), {});
});
test("Automatic mode limits expensive effects on modest devices", () => {
  for (const hints of [
    { hardwareConcurrency: 4 },
    { deviceMemory: 2 },
    { connection: { saveData: true } },
  ])
    assert.ok(shouldSimplifyEffects(hints));
  assert.equal(shouldSimplifyEffects({}), false);
  assert.equal(shouldSimplifyEffects({ hardwareConcurrency: 8, deviceMemory: 8 }), false);
});
test("Page direction follows history, including replacements", () => {
  const entry = (i: number) => ({ pathname: "/areas", state: { __TSR_index: i } });
  assert.equal(navigationDirection(entry(3), entry(4)), "alo-forward");
  assert.equal(navigationDirection(entry(4), entry(3)), "alo-back");
  assert.equal(navigationDirection(entry(3), entry(3)), null);
});
