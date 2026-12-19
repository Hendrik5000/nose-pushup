import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const styles = readFileSync("src/studio-settings.css", "utf8");

test("settings search draws one visible, theme-aware focus ring", () => {
  assert.match(
    styles,
    /input\.settings-search-input:focus-visible\s*\{[^}]*outline: 2px solid var\(--ring\)/,
  );
  assert.doesNotMatch(styles, /\.settings-search-field:focus-within/);
});

test("narrow settings preserve room for a readable title and retain a home action", () => {
  assert.match(styles, /grid-template-columns: 2\.75rem minmax\(0, 1fr\) 2\.75rem;/);
  assert.match(styles, /\.settings-header-profile-shortcut\s*\{\s*display: none;/);
  assert.match(styles, /html:root:has\(main\.alo-profile-page\) body\s*\{\s*min-width: 0;/);
});
