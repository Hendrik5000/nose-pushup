import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync("src/components/postfach/PostfachPage.tsx", "utf8");
const css = readFileSync("src/components/postfach/postfach-filter-bar.css", "utf8");

test("only confirmed empty invitation and reminder cards are compacted", () => {
  assert.match(
    page,
    /data-postfach-empty=\{\s*postfach.available &&\s*!postfach.loading &&\s*!postfach.syncStatus\?\.failed &&\s*!open.length/,
  );
  assert.match(
    page,
    /data-postfach-empty=\{\s*reminderCurrent && !reminderError && !reminders.length/,
  );
  assert.match(
    readFileSync("src/components/postfach/postfach.css", "utf8"),
    /& \[data-postfach-empty\] \{[^}]*min-block-size: 56px/,
  );
  assert.match(page, /postfach\.respondFriend\(item, true\)/);
  assert.match(page, /postfach\.respondBattle\(item, false\)/);
  assert.match(page, /Aufgaben konnten nicht geladen werden/);
});

test("inbox filter strip fits narrow screens by scrolling, preserving accessible 44px controls", () => {
  assert.match(
    css,
    /\.alo-postfach-page .alo-postfach-filter-grid \{[\s\S]*?flex-wrap: nowrap;[\s\S]*?overflow-x: auto/,
  );
  assert.match(css, /\.alo-postfach-page .alo-postfach-filter-button \{[\s\S]*?min-height: 44px/);
  assert.match(css, /\.alo-postfach-filter-button\[aria-pressed="true"\]/);
  assert.match(css, /\.alo-postfach-filter-button:focus-visible/);
});

test("header and search are flatter without hiding sync status or history", () => {
  assert.match(page, /<AppPageHeader\s+title="Postfach"/);
  assert.match(page, /data-postfach-compact-search/);
  assert.match(page, /data-postfach-sync/);
  assert.match(css, /\[data-postfach-compact-search\] input/);
  assert.match(page, /Aktualisierung nicht bestätigt/);
  assert.match(page, /id="postfach-history"/);
});
