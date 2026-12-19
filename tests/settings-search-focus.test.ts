import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const styles = readFileSync("src/studio-settings.css", "utf8");

test("settings search draws one visible focus ring around the full group", () => {
  assert.match(
    styles,
    /\.settings-search-field:focus-within\s*\{[^}]*outline: 2px solid var\(--ring\)/,
  );
  assert.match(styles, /input\.settings-search-input:focus-visible\s*\{[^}]*outline: none/);
});
