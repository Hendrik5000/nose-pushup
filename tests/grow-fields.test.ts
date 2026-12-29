import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const files = (dir: string, end: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(dir, entry.name), end)
      : entry.name.endsWith(end)
        ? [join(dir, entry.name)]
        : [],
  );

test("no text field is given a fixed height or a corner to pull at", () => {
  for (const file of files("src", ".tsx")) {
    const source = readFileSync(file, "utf8");
    for (const [tag] of source.matchAll(/<textarea\b[\s\S]*?\/>/g)) {
      assert.doesNotMatch(
        tag,
        /resize-y|maxHeight|overflow-y-auto|(?<![\w-])h-\d/,
        `${file}: ${tag}`,
      );
      const rows = Number(tag.match(/rows=\{(\d+)\}/)?.[1] ?? 2);
      assert.ok(rows <= 6, `${file}: src/alo-fields.css knows up to 6 rows`);
    }
  }
});
test("styles leave the height of text fields to their text", () => {
  for (const file of files("src", ".css"))
    for (const [rule, selector] of readFileSync(file, "utf8").matchAll(
      /([^{};]*\btextarea[^{};]*)\{[^{}]*/g,
    )) {
      if (/::?placeholder/.test(selector)) continue;
      assert.doesNotMatch(rule, /resize:\s*(vertical|both)/, file);
      const limit = rule.match(/max-height:\s*([^;]+)/)?.[1];
      if (limit) assert.match(limit, /--alo-composer-max|dvh/, `${file}: ${selector.trim()}`);
    }
});
