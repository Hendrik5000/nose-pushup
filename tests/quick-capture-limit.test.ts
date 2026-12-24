import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { serializeQuickCaptureText } from "../src/lib/quick-capture-export.ts";

test("the full oversize draft can be exported without silently trimming input", () => {
  const full = "  " + "x".repeat(20001) + "\n\n  ";
  assert.equal(serializeQuickCaptureText({ text: full }, true), full);
  assert.equal(serializeQuickCaptureText({ text: "    " }, true), "    ");
  assert.equal(
    serializeQuickCaptureText({ title: "  title  ", text: full }, true),
    "  title  \n\n" + full,
  );
  assert.equal(serializeQuickCaptureText({ text: "  legacy  " }), "legacy");
});

test("capture marks oversized input without truncation and guards before writing", () => {
  const source = readFileSync("src/components/alo/QuickCapture.tsx", "utf8");
  assert.doesNotMatch(source, /maxLength=\{(?:20000|200)\}/);
  assert.match(source, /aria-invalid=\{overTextLimit \|\| undefined\}/);
  assert.match(source, /if \(overTextLimit \|\| overTitleLimit\) \{/);
  assert.ok(
    source.indexOf("if (overTextLimit || overTitleLimit)") <
      source.indexOf('putAlo(\n        "capture"'),
  );
  assert.ok(source.includes("text,\n          url:"));
  assert.match(source, /title: title.trim\(\) \|\| attachment\?\.name \|\| "Unbenannt"/);
});
