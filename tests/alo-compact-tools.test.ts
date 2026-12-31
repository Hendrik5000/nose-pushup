import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (file: string) => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");

test("tools and games share one page head without altering existing tool actions", () => {
  const games = read("routes/_authenticated/games.tsx");
  const tools = read("routes/_authenticated/tools.tsx");
  for (const route of [games, tools]) {
    assert.match(route, /import "@\/alo-compact-list.css"/);
    assert.match(route, /className="alo-compact-list-header"/);
  }
  assert.match(tools, /className="alo-compact-list-row"/);
  assert.match(tools, /ref=\{search\}/);
  assert.match(tools, /search\.current\?\.focus\(\)/);
  assert.match(tools, /onClick=\{onToggle \?\? \(\(\) => open\(id\)\)\}/);
  assert.match(
    tools,
    /onToggle=\{editingFavorites \? \(\) => toggleFavorite\(id\) : undefined\}/,
  );
  assert.match(tools, /if \(!isStudio\(id\)\) return openTool\(id\);/);
  assert.match(tools, /new CustomEvent\("alo-open", \{ detail: toolId \}\)/);
  assert.match(read("alo-compact-list.css"), /min-height: 52px/);
});
