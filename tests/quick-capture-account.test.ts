import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = readFileSync("src/components/alo/QuickCapture.tsx", "utf8");

test("capture forms remount for account changes and reject stale async callbacks", () => {
  assert.match(source, /<AccountQuickCapture key=\{props.userId\}/);
  assert.match(source, /token === generation.current && getAloOwner\(\) === userId/);
  assert.match(source, /generation.current \+= 1/);
  assert.match(source, /const data = await fileToData\(file\);\s*if \(isCurrent\(token\)\)/);
  assert.match(
    source,
    /await navigator.mediaDevices.getUserMedia\(\{ audio: true \}\);[\s\S]*?if \(!isCurrent\(token\)\) \{\s*media.getTracks\(\).forEach\(\(t\) => t.stop\(\)\)/,
  );
  assert.match(source, /if \(recorder.current !== rec\) return false/);
  assert.match(source, /if \(!finish\(\) \|\| !isCurrent\(token\)\) return/);
});

test("only current complete account data can be saved and selected collections are rechecked", () => {
  const save = source.slice(source.indexOf("  const save ="), source.indexOf("  const exportText"));
  assert.match(save, /!isCurrent\(generation.current\) \|\| pending.current \|\| saving.current/);
  assert.match(save, /listAlo\("collection", userId\).find|listAlo\("collection", userId\).some/);
  assert.match(save, /putAlo\(/);
  assert.match(save, /undefined,\s*userId/);
  assert.match(source, /disabled=\{busy \|\| recording\}/);
});
