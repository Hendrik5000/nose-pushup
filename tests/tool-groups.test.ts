import assert from "node:assert/strict";
import test from "node:test";
import { ALO_TOOLS } from "../src/lib/alo-tools.ts";
import { ALO_WORKSPACE_MENU_ORDER } from "../src/lib/home-app-menus.ts";
import { cropTo, studios } from "../src/lib/studio.ts";
import { isKnownTool, recentTools, TOOL_GROUPS, toolTurn } from "../src/lib/tool-groups.ts";

test("every tool stands in exactly one group", () => {
  const grouped = TOOL_GROUPS.flatMap(({ tools }) => [...tools]).sort();
  const all = [
    ...ALO_WORKSPACE_MENU_ORDER,
    ...Object.keys(ALO_TOOLS),
    ...Object.keys(studios),
  ].sort();
  assert.deepEqual(grouped, all);
  assert.equal(new Set(grouped).size, grouped.length);
  assert.ok(grouped.every(isKnownTool));
  assert.equal(isKnownTool("darts"), false);
  assert.equal(isKnownTool("unknown"), false);
  assert.equal(toolTurn("qr"), toolTurn("pdf"));
  assert.notEqual(toolTurn("qr"), toolTurn("study"));
});

test("the last tools: newest first, at most four, nothing unknown", () => {
  assert.deepEqual(recentTools(null), []);
  assert.deepEqual(recentTools("{broken"), []);
  assert.deepEqual(recentTools('{"pdf":1}'), []);
  assert.deepEqual(recentTools('["pdf","gone",7,null,"pdf","qr"]'), ["pdf", "qr"]);
  assert.deepEqual(recentTools('["pdf","qr","clip","today"]', "qr"), [
    "qr",
    "pdf",
    "clip",
    "today",
  ]);
  assert.deepEqual(recentTools('["pdf","qr","clip","today"]', "study"), [
    "study",
    "pdf",
    "qr",
    "clip",
  ]);
});

test("a crop keeps its shape, stays inside the picture and sits in the middle", () => {
  assert.deepEqual(cropTo(0, 300, 200), [0, 0, 300, 200]);
  assert.deepEqual(cropTo(1, 300, 200), [50, 0, 200, 200]);
  assert.deepEqual(cropTo(16 / 9, 1600, 1600), [0, 350, 1600, 900]);
  for (const ratio of [1, 16 / 9, 9 / 16])
    for (const [width, height] of [
      [1, 1],
      [1, 4000],
      [4000, 3],
      [1919, 1080],
    ]) {
      const [left, top, w, h] = cropTo(ratio, width, height);
      assert.ok(w >= 1 && h >= 1 && left >= 0 && top >= 0);
      assert.ok(left + w <= width && top + h <= height);
    }
});
