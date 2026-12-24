import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (file: string) => readFileSync(file, "utf8");

test("notification filters keep their existing IDs and accessible selection, with real unread count", () => {
  const source = read("src/components/postfach/PostfachFilterBar.tsx");
  assert.match(source, /ALO_NOTIFICATION_FILTERS\.map/);
  assert.match(source, /aria-pressed=\{filter === id\}/);
  assert.match(source, /onChange\(id\)/);
  assert.match(source, /count > 99 \? "99\+"/);
  assert.match(source, /aria-label=\{badge \?/);
  const css = read("src/components/postfach/postfach-filter-bar.css");
  assert.match(css, /repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(css, /repeat\(6, minmax\(0, 1fr\)\)/);
  assert.match(css, /min-height: 60px/);
});

test("empty illustrations only appear for available completed empty notification lists", () => {
  const page = read("src/components/postfach/PostfachPage.tsx");
  assert.match(
    page,
    /postfach\.available &&\s*!postfach\.loading &&\s*!postfach\.syncStatus\?\.failed &&\s*open\.length === 0 &&\s*\(?\s*<PostfachEmpty/,
  );
  assert.match(
    page,
    /postfach\.available &&\s*!postfach\.loading &&\s*!postfach\.syncStatus\?\.failed &&\s*rest\.length === 0 &&\s*\(?\s*<PostfachEmpty/,
  );
});

test("history removal requires an explicit current-account and current-selection confirmation", () => {
  const page = readFileSync("src/components/postfach/PostfachPage.tsx", "utf8");
  assert.ok(page.includes("clearIntent.epoch === getAloOwnerEpoch()"));
  assert.ok(page.includes("getAloOwnerEpoch() !== clearIntent.epoch"));
  assert.ok(page.includes("clearIntent.ids.length === rest.length"));
  assert.ok(page.includes("clearIntent.ids.every((id) => rest.some((item) => item.id === id))"));
  assert.ok(page.includes("await postfach.remove(clearIntent.ids)"));
  assert.doesNotMatch(page, /postfach\.remove\(rest\.map/);
});
