import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { searchTutorials } from "../src/lib/tutorial-search.ts";

const tours = [
  {
    id: "apps",
    title: "Apps & Dock",
    description: "Apps anheften",
    steps: [{ title: "Ordner öffnen" }, { title: "Größe ändern" }],
  },
  {
    id: "sport",
    title: "Fußball",
    description: "Spieltage und Tabellen",
    steps: [{ title: "Teams wählen" }],
  },
];

test("blank queries retain original order without step labels", () => {
  assert.deepEqual(
    searchTutorials(tours, "  "),
    tours.map((tutorial) => ({ tutorial, stepTitle: null })),
  );
});
test("multi-term and German-aware search finds an existing tutorial or a specific step", () => {
  assert.deepEqual(searchTutorials(tours, "oeffnen dock"), [
    { tutorial: tours[0], stepTitle: "Ordner öffnen" },
  ]);
  assert.deepEqual(searchTutorials(tours, "FUSSBALL tabellen"), [
    { tutorial: tours[1], stepTitle: null },
  ]);
  assert.deepEqual(searchTutorials(tours, "groesse aendern"), [
    { tutorial: tours[0], stepTitle: "Größe ändern" },
  ]);
  assert.deepEqual(searchTutorials(tours, "ordner teams"), []);
  assert.deepEqual(searchTutorials(tours, "ordner groesse"), []);
  assert.deepEqual(searchTutorials(tours, "x".repeat(121)), []);
});
test("directory keeps tutorial opening explicit and provides an independent search reset", () => {
  const source = readFileSync(
    new URL("../src/routes/_authenticated/profile-page-impl.tsx", import.meta.url),
    "utf8",
  );
  const directory = source.slice(
    source.indexOf("function TutorialDirectory"),
    source.indexOf("function Field("),
  );
  assert.match(directory, /searchTutorials\(ALL_TUTORIALS, query\)/);
  assert.match(directory, /aria-label="Tutorials durchsuchen"/);
  assert.match(directory, /setQuery\(""\);\s*inputRef.current\?\.focus\(\)/);
  assert.match(directory, /onClick=\{\(\) => onStartTutorial\(tutorial.id\)\}/);
  assert.match(directory, /Passender Schritt: \{stepTitle\}/);
});
