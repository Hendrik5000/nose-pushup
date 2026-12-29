import { test } from "node:test";
import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import {
  shouldSimplifyEffects,
  normalizeA11yPrefs,
  a11yDataAttributes,
} from "../src/lib/alo-preferences";
import { goalMoment } from "../src/lib/alo-milestones";
import { friendWeek } from "../src/lib/shared-interests";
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

/** Scenes with a rhythm of their own: a dart in flight and drawings that sway. */
const OWN_RHYTHM = /darts-throw-stage|studio-utilities/;
test("Transitions use the shared times", () => {
  const fixed = globSync("src/**/*.css")
    .filter((file) => !OWN_RHYTHM.test(file))
    .flatMap((file) => {
      const css = readFileSync(file, "utf8").replace(/\/\*[^]*?\*\//g, "");
      return [...css.matchAll(/(?<![\w-])transition(?:-duration)?:([^;{}]*)/g)]
        .flatMap(([, value]) => value.split(/,(?![^(]*\))/))
        .map((part) => /(?<![\w.-])(\d*\.?\d+)(m?s)\b/.exec(part))
        .filter((time) => time && Number(time[1]) * (time[2] === "s" ? 1000 : 1) > 1)
        .filter((time) => Number(time![1]) * (time![2] === "s" ? 1000 : 1) <= 480)
        .map((time) => `${file}: ${time![0]}`);
    });
  assert.deepEqual(fixed, []);
});
test("A daily goal is celebrated once, and only when it was still open before", () => {
  assert.deepEqual(goalMoment(null, "d1", true), { celebrate: false, store: "d1:done" });
  assert.deepEqual(goalMoment(null, "d1", false), { celebrate: false, store: "d1:open" });
  assert.deepEqual(goalMoment("d1:open", "d1", true), { celebrate: true, store: "d1:done" });
  assert.deepEqual(goalMoment("d1:done", "d1", true), { celebrate: false, store: null });
  // Taking a glass back and adding it again is not a second success.
  assert.deepEqual(goalMoment("d1:done", "d1", false), { celebrate: false, store: null });
  assert.equal(goalMoment("d1:open", "d2", true).celebrate, false);
  assert.equal(goalMoment("d1:done", "d2", false).store, "d2:open");
});
test("A friend's week counts only that friend's shared days", () => {
  const day = (user_id: string, day: string, sessions: number, total_reps: number) => ({
    user_id,
    day,
    sessions,
    total_reps,
  });
  const days = [
    day("a", "2026-12-20", 5, 500),
    day("a", "2026-12-26", 1, 30),
    day("a", "2026-12-27", 2, 40),
    day("a", "2026-12-28", 0, 0),
    day("b", "2026-12-27", 9, 900),
  ];
  assert.deepEqual(friendWeek(days, "a", "2026-12-22"), { days: 2, sessions: 3, reps: 70 });
  assert.deepEqual(friendWeek([], "a", "2026-12-22"), { days: 0, sessions: 0, reps: 0 });
});
