import assert from "node:assert/strict";
import test from "node:test";
import { meltDockPins, type AloDockLayout } from "../src/lib/alo-dock-folders";
import { followThrough, splitLine } from "../src/lib/follow-through";
import { applyTone, PLAIN_TONE } from "../src/lib/studio";

const names: Record<string, string> = { a: "Mira", b: "Nexus", c: "Gesundheitsübersicht Woche" };
const label = (id: string) => names[id] ?? id;
const layout: AloDockLayout = { pins: ["a", "b", "c"], folders: [] };

test("two apps melt into one folder where the second one stood", () => {
  const next = meltDockPins(layout, "a", "b", label)!;
  assert.deepEqual(next.pins, ["folder:1", "c"]);
  assert.deepEqual(next.folders, [{ id: "folder:1", label: "Nexus & Mira", apps: ["b", "a"] }]);
  assert.deepEqual(layout.pins, ["a", "b", "c"], "the old arrangement stays for undo");
  // A name that does not fit is never cut in the middle of a word.
  assert.equal(meltDockPins(layout, "a", "c", label)!.folders[0].label, "Neuer Ordner");
});
test("a folder takes an app in from both directions, and two folders stay apart", () => {
  const folders = [
    { id: "folder:1", label: "Eins", apps: ["a"] },
    { id: "folder:2", label: "Zwei", apps: ["c"] },
  ];
  const full = { pins: ["folder:1", "b", "folder:2"], folders };
  for (const [from, onto] of [
    ["b", "folder:1"],
    ["folder:1", "b"],
  ]) {
    const next = meltDockPins(full, from, onto, label)!;
    assert.deepEqual(next.pins, ["folder:1", "folder:2"]);
    assert.deepEqual(next.folders[0].apps, ["a", "b"]);
  }
  assert.equal(meltDockPins(full, "folder:1", "folder:2", label), null);
  assert.equal(meltDockPins(full, "b", "b", label), null);
  assert.equal(meltDockPins(full, "b", "missing", label), null);
});
test("the ends of the line come after the finger, pass it once and rest", () => {
  let ends = { at: 20, speed: 0 };
  ends = followThrough(ends, 80, 1 / 60);
  assert.ok(ends.at < 30, "they start late");
  let most = 0;
  for (let frame = 0; frame < 120; frame++) {
    ends = followThrough(ends, 80, 1 / 60);
    most = Math.max(most, ends.at);
  }
  assert.ok(most > 82 && most < 100);
  assert.ok(Math.abs(ends.at - 80) < 0.1);
  assert.match(splitLine(50, 50, 100), /^M 50 0 C 50 25 50 25 50 50 C 50 75 50 75 50 100$/);
});
test("light and colour change the picture, and zero leaves every pixel alone", () => {
  const pixels = () => new Uint8ClampedArray([200, 100, 50, 255]);
  const same = pixels();
  applyTone(same, PLAIN_TONE);
  assert.deepEqual(same, pixels());
  const lighter = pixels();
  applyTone(lighter, { ...PLAIN_TONE, light: 20 });
  assert.deepEqual([...lighter], [232, 132, 82, 255]);
  const grey = pixels();
  applyTone(grey, { ...PLAIN_TONE, colour: -50 });
  assert.equal(new Set(grey.slice(0, 3)).size, 1);
});
