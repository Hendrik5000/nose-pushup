import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { matchesWorkspaceTool } from "../src/lib/workspace-tool-search.ts";
const privacy = {
  id: "privacy",
  label: "Daten & Datenschutz",
  description: "Synchronisierung und Datenfreigaben verwalten.",
};
const capture = {
  id: "capture",
  label: "Schnell speichern",
  description: "Notizen, Links und Anhänge in Alo ablegen.",
};
const today = {
  id: "today",
  label: "Tagesübersicht",
  description: "Gespeicherte Inhalte und Aufgaben für heute ansehen.",
};
test("matches multiple words across the local tool name and description in any order", () => {
  assert.equal(matchesWorkspaceTool(privacy, "daten verwalten"), true);
  assert.equal(matchesWorkspaceTool(privacy, "VERWALTEN DATEN"), true);
  assert.equal(matchesWorkspaceTool(capture, "daten verwalten"), false);
});
test("German umlaut, transliteration, aliases and empty queries work", () => {
  assert.equal(matchesWorkspaceTool(capture, "anhaenge notizen"), true);
  assert.equal(matchesWorkspaceTool(today, "tagesuebersicht"), true);
  assert.equal(matchesWorkspaceTool(privacy, "privatsphaere"), true);
  assert.equal(matchesWorkspaceTool(privacy, "   "), true);
  assert.equal(matchesWorkspaceTool(privacy, "flugzeug"), false);
  const cook = { id: "recipes", label: "Kochbuch", description: "Portionen und Einkaufsliste" };
  assert.equal(matchesWorkspaceTool(cook, "rezept"), true);
});
test("directory search is local and reset returns focus without opening a tool", () => {
  const route = readFileSync(
    new URL("../src/routes/_authenticated/tools.tsx", import.meta.url),
    "utf8",
  );
  assert.match(route, /orderedTools.filter\(\(tool\) => matchesWorkspaceTool\(tool, query\)\)/);
  assert.match(
    route,
    /const clearSearch = \(\) => \{\s*setQuery\(""\);\s*search.current\?\.focus\(\);\s*\}/,
  );
  assert.match(route, /aria-label="Suche löschen"/);
  // Only what the search left over is known to the shelves.
  assert.match(route, /of filtered\)\s*found\.set\(id,/);
  assert.match(route, /tools\.filter\(\(id\) => found\.has\(id\)\)/);
  assert.match(
    route,
    /window.dispatchEvent\(new CustomEvent\("alo-open", \{ detail: toolId \}\)\)/,
  );
});
