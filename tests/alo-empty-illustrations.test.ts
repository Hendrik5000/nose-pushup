import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (file: string) => readFileSync(file, "utf8");

test("Alo empty states use local decorative vectors and preserve the content and action contract", () => {
  const component = read("src/components/alo/AloEmptyState.tsx");
  assert.match(component, /aria-hidden="true"/);
  assert.match(component, /focusable="false"/);
  assert.match(component, /data-empty-illustration=\{kind\}/);
  assert.match(component, /\{title\}/);
  assert.match(component, /\{hint\}/);
  assert.match(component, /\{action\}/);
  assert.doesNotMatch(component, /https?:|<image\b|<foreignObject\b|<script\b/);
  const css = read("src/components/alo/alo-empty-state.css");
  assert.doesNotMatch(css, /border\s*:/);
  assert.match(css, /min-width: 0/);
});

test("browser only renders each illustration for the actual empty collection", () => {
  const browser = read("src/components/browser/BrowserLibrary.tsx");
  assert.match(
    browser,
    /browserExtras\.bookmarks\.length === 0 \? \(\s*<AloEmptyState\s+illustration="bookmarks"/,
  );
  assert.match(
    browser,
    /browserExtras\.readingList\.length === 0 \? \(\s*<AloEmptyState\s+illustration="reading-list"/,
  );
  assert.match(browser, /saved\(browserExtras\.bookmarks\)/);
  assert.match(browser, /saved\(browserExtras\.readingList\)/);
});

test("search illustration is scoped to a joined, completed search with no matching results", () => {
  const component = read("src/components/alo/GlobalSearch.tsx");
  assert.match(
    component,
    /query\.trim\(\) && submitted && !busy && visibleHits\.length === 0 && \(\s*<AloEmptyState\s+illustration="search"/,
  );
  assert.match(component, /Nutze einen kürzeren Suchbegriff/);
  const css = read("src/components/alo/alo-empty-state.css");
  assert.doesNotMatch(css, /\.alo-empty-state\b/);
  assert.match(css, /\.alo-illustrated-empty\s*\{/);
});
