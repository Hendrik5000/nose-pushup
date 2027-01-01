import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  appendRunwareResult,
  clearRunwareSources,
  isCurrentRunwareOwner,
  RUNWARE_VISIBLE_RESULTS,
  RunwareSourceWindow,
  type RunwareVisibleResult,
} from "../src/lib/runware-result-sources";
import type { RunwareResult } from "../src/lib/runware";

const picture = (id: string): RunwareResult => ({
  id,
  kind: "image",
  capability: "image-editing",
  model: "synthetic",
  url: "https://im.runware.ai/image/result.png",
  cost: 0.0123,
});
const image = (id: string) => `data:image/png;base64,synthetic-${id}`;

test("before-images remain attached to their own newest ten visible results", () => {
  const window = new RunwareSourceWindow();
  window.open();
  const lease = window.capture();
  let entries: RunwareVisibleResult[] = [];
  for (let i = 0; i < 13; i++) {
    const id = String(i);
    const result = picture(id);
    entries = appendRunwareResult(
      entries,
      result,
      window.sourceFor(lease, { requestId: id, inputImage: image(id) }, result),
    );
  }
  assert.equal(entries.length, RUNWARE_VISIBLE_RESULTS);
  assert.deepEqual(
    entries.map(({ result }) => result.id),
    ["12", "11", "10", "9", "8", "7", "6", "5", "4", "3"],
  );
  assert.ok(entries.every(({ result, source }) => source === image(result.id)));
  assert.ok(!entries.some(({ source }) => source === image("2")));
});

test("a repeated result cannot retain a previous image under the same id", () => {
  const original = picture("one");
  const entries = appendRunwareResult([], original, image("one"));
  const updated = appendRunwareResult(entries, { ...original, cost: 0.02 });
  assert.equal(updated.length, 1);
  assert.equal(updated[0].source, undefined);
  assert.equal(updated[0].result.cost, 0.02);
});

test("close clears local source data but preserves real result identity, history and cost", () => {
  const original = picture("one");
  const entries = appendRunwareResult([], original, image("one"));
  const cleared = clearRunwareSources(entries);
  assert.deepEqual(cleared, [{ result: original }]);
  assert.equal(cleared[0].result, original);
  assert.equal(cleared[0].result.cost, 0.0123);
});

test("close/reopen and unmount revoke delayed image completions without losing their result", () => {
  const window = new RunwareSourceWindow();
  window.open();
  const old = window.capture();
  const result = picture("one");
  const request = { requestId: "one", inputImage: image("one") };
  assert.equal(window.sourceFor(old, request, result), image("one"));
  window.close();
  assert.equal(window.capture(), null);
  assert.equal(window.sourceFor(old, request, result), undefined);
  window.open();
  assert.equal(window.sourceFor(old, request, result), undefined);
  assert.deepEqual(appendRunwareResult([], result, window.sourceFor(old, request, result)), [
    { result },
  ]);
  const fresh = window.capture();
  assert.equal(window.sourceFor(fresh, request, result), image("one"));
  window.close();
  assert.equal(window.sourceFor(fresh, request, result), undefined);
});

test("unrelated result ids and non-image outputs never inherit a source", () => {
  const window = new RunwareSourceWindow();
  window.open();
  const lease = window.capture();
  const request = { requestId: "one", inputImage: image("one") };
  assert.equal(window.sourceFor(lease, request, picture("two")), undefined);
  assert.equal(window.sourceFor(lease, request, { id: "one", kind: "text" }), undefined);
  assert.equal(window.sourceFor(lease, { requestId: "one" }, picture("one")), undefined);
  assert.equal(window.sourceFor(null, request, picture("one")), undefined);
});

test("owner guard rejects cross-account, logged-out, and A → B → A completions", () => {
  assert.ok(isCurrentRunwareOwner("A", 1, "A", 1));
  assert.equal(isCurrentRunwareOwner("A", 1, "B", 2), false);
  assert.equal(isCurrentRunwareOwner("A", 1, "A", 3), false);
  assert.equal(isCurrentRunwareOwner("A", 1, null, 2), false);
  assert.equal(isCurrentRunwareOwner(null, 1, null, 1), false);
});

test("Runware dialog wires per-owner remount, immediate close cleanup and late-result guards", () => {
  const ui = readFileSync(
    new URL("../src/components/alo/MiraRunwareTools.tsx", import.meta.url),
    "utf8",
  );
  assert.match(ui, /useSyncExternalStore\(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch\)/);
  assert.match(ui, /key=\{\`\$\{props.userId \?\? ""\}:\$\{ownerEpoch\}\`\}/);
  assert.match(
    ui,
    /isCurrentRunwareOwner\(userId, ownerEpoch, getAloOwner\(\), getAloOwnerEpoch\(\)\)/,
  );
  assert.match(ui, /if \(open\) sourceWindow.open\(\)/);
  assert.match(ui, /return \(\) => sourceWindow.close\(\)/);
  assert.match(ui, /if \(!next\) clearLocalImages\(\)/);
  assert.match(ui, /else clearLocalImages\(\)/);
  assert.match(
    ui,
    /const clearLocalImages = useCallback\(\(\) => \{\s*sourceWindow.close\(\);\s*fileRead.current \+= 1;\s*setImage\(undefined\);\s*setImageName\(""\);\s*setReview\(false\);\s*setResults\(clearRunwareSources\)/,
  );
  assert.match(ui, /generation !== fileRead.current \|\| !ownsCurrent\(\)/);
  assert.match(
    ui,
    /if \(!open \|\| !ownsCurrent\(\) \|\| sourceWindow.capture\(\) === null\) return;/,
  );
  assert.match(
    ui,
    /const sourceLease = sourceWindow.capture\(\);\s*if \(sourceLease === null\) return;\s*busyRef.current = true;/,
  );
  assert.match(
    ui,
    /ownsCurrent\(\)\s*\? appendRunwareResult\(old, result, sourceWindow.sourceFor\(sourceLease, request, result\)\)/,
  );
  assert.match(ui, /source=\{open \? source : undefined\}/);
  assert.doesNotMatch(ui, /sources.current|localStorage|sessionStorage/);
  assert.match(ui, /confirmed: true as const/);
  assert.match(ui, /Nicht blind wiederholen/);
});
