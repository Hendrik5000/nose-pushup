import assert from "node:assert/strict";
import test from "node:test";
import { ALO_TOOL_CATALOG } from "../src/lib/alo-tool-catalog";
import { ALO_TOOLS } from "../src/lib/alo-tools";
import { ALO_WORKSPACE_TOOLS } from "../src/lib/home-app-menus";
import { studios } from "../src/lib/studio";
import { rankAloSearch } from "../src/lib/alo-search-ranking";

test("the built-in public tool catalogue covers all existing tools once with a real kind", () => {
  const ids = ALO_TOOL_CATALOG.map((entry) => entry.id);
  assert.deepEqual(
    [...ids].sort(),
    [
      ...Object.keys(ALO_TOOLS),
      ...ALO_WORKSPACE_TOOLS.map((tool) => tool.id),
      ...Object.keys(studios),
    ].sort(),
  );
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(
    ids.some((id) => String(id) === "darts"),
    false,
  );
  assert.equal(ALO_TOOL_CATALOG.filter((tool) => tool.kind === "small").length, 24);
  assert.equal(ALO_TOOL_CATALOG.filter((tool) => tool.kind === "workspace").length, 6);
  assert.equal(ALO_TOOL_CATALOG.filter((tool) => tool.kind === "studio").length, 12);
  assert.ok(ALO_TOOL_CATALOG.every((tool) => tool.group && tool.title && tool.description));
});

test("tool search understands actual aliases and ranks the selected catalogue title first", () => {
  const hits = ALO_TOOL_CATALOG.map((entry) => ({
    ...entry,
    text: entry.description,
    source: "Alo · Werkzeug",
    searchText: `${entry.id} ${entry.group} ${entry.aliases}`,
  }));
  assert.equal(rankAloSearch(hits, "PDF-Studio")[0]?.id, "pdf");
  assert.equal(rankAloSearch(hits, "QR-Code")[0]?.id, "qr");
  assert.equal(rankAloSearch(hits, "Maximalkraft")[0]?.id, "max");
  assert.equal(rankAloSearch(hits, "Studios nicht vorhanden")[0], undefined);
});
