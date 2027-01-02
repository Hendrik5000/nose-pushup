import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  SPOTLIGHT_AREAS,
  spotlightAreaHits,
  spotlightAlarmTime,
  spotlightRouteActions,
} from "../expo/spotlight-results.ts";
import { spotlightAnswer } from "../expo/spotlight-answer.ts";

const results = [
  { id: "Training" },
  { id: "Mira" },
  { id: "Übungen" },
  { id: "Nexus" },
  { id: "Programme" },
  { id: "Health" },
  { id: "Rangliste" },
  { id: "Clubs" },
  { id: "Postfach" },
  { id: "Alo News" },
  { id: "Spiele" },
  { id: "Dashboard" },
  { id: "Werkzeuge" },
  { id: "Marketplace" },
  { id: "Einstellungen" },
  { id: "Wecker" },
  { id: "private-message" },
  { id: "__proto__" },
];
const availableRoutes = results.map(({ id }) => id);

test("native Spotlight category filters preserve actual app order, with no private or Web-only items", () => {
  assert.deepEqual(
    SPOTLIGHT_AREAS.map(([, label]) => label),
    ["Alle", "Training", "Mira", "Nexus", "Alo"],
  );
  assert.deepEqual(spotlightAreaHits(results, "all"), results.slice(0, 16));
  assert.deepEqual(
    spotlightAreaHits(results, "training").map(({ id }) => id),
    ["Training", "Übungen", "Programme", "Health", "Rangliste", "Clubs"],
  );
  assert.deepEqual(
    spotlightAreaHits(results, "mira").map(({ id }) => id),
    ["Mira"],
  );
  assert.deepEqual(
    spotlightAreaHits(results, "nexus").map(({ id }) => id),
    ["Nexus", "Postfach"],
  );
  assert.deepEqual(
    spotlightAreaHits(results, "alo").map(({ id }) => id),
    ["Alo News", "Spiele", "Dashboard", "Werkzeuge", "Marketplace", "Einstellungen", "Wecker"],
  );
  assert.deepEqual(spotlightAreaHits([{ id: "Training" }], "mira"), []);
});

test("training intents expose real selection routes, never start or save a workout", () => {
  for (const query of ["Training", "  Training  starten ", "trainieren", "Workout", "Sport"])
    assert.deepEqual(
      spotlightRouteActions(query, availableRoutes).map(({ route, label }) => ({ route, label })),
      [
        { route: "Übungen", label: "Übungen auswählen" },
        { route: "Programme", label: "Trainingsprogramme ansehen" },
      ],
      query,
    );
  assert.deepEqual(
    spotlightRouteActions("Training planen", availableRoutes).map(({ route }) => route),
    ["Programme"],
  );
  assert.deepEqual(
    spotlightRouteActions("Nachricht schreiben", availableRoutes).map(({ route }) => route),
    ["Nexus"],
  );
  assert.deepEqual(
    spotlightRouteActions("Training", ["Programme"]).map(({ route }) => route),
    ["Programme"],
  );
  assert.deepEqual(spotlightRouteActions("Training", []), []);
  assert.deepEqual(
    spotlightRouteActions("Werkzeuge öffnen", availableRoutes).map(({ route }) => route),
    ["Werkzeuge"],
  );
  assert.deepEqual(spotlightRouteActions("Werkzeuge öffnen", ["Mira"]), []);
});

test("alarm phrases create a bounded native draft action, never an alarm write", () => {
  for (const [query, expected] of [
    ["Wecker 6:45", "06:45"],
    ["Wecker um 23:59 Uhr", "23:59"],
    ["Wecker 00:00", "00:00"],
  ]) {
    assert.equal(spotlightAlarmTime(query), expected);
    const [action] = spotlightRouteActions(query, availableRoutes);
    assert.equal(action.route, "Wecker");
    assert.equal(action.alarmTime, expected);
    assert.equal(action.tool, undefined);
    assert(action.detail.includes("Entwurf"));
    assert.deepEqual(spotlightRouteActions(query, ["Mira"]), []);
  }
  for (const query of [
    "Wecker",
    "Wecker 24:00",
    "Wecker 7:1",
    "Wecker 7:00 aktivieren",
    "Wecker 6:45 und 7:00",
  ])
    assert.equal(spotlightAlarmTime(query), null);
});

test("unsupported, invalid, private or arithmetic input cannot turn into native actions", () => {
  for (const query of [
    "Wecker",
    "Wecker 25:00",
    "Wecker 6:60",
    "Wecker 6:45 speichern",
    "300 ml Wasser",
    "privat",
    "Mira",
    "Private Nachrichten",
    "Nachricht schreiben und senden",
    "Training speichern",
    "Training abbrechen",
    "Training\u0000",
    "Training\n",
    "x".repeat(121),
    "2+2",
    "90 min in h",
    null,
  ])
    assert.deepEqual(spotlightRouteActions(query, availableRoutes), []);
  assert.equal(spotlightAnswer("2+2")?.text, "4");
  assert.equal(spotlightAnswer("90 min in h")?.text, "1,5 h");
});

test("direct actions hand off only to demonstrated Shell routes, after an explicit tap", () => {
  const panel = readFileSync(new URL("../expo/Spotlight.js", import.meta.url), "utf8");
  const library = readFileSync(new URL("../expo/Library.js", import.meta.url), "utf8");
  const shell = readFileSync(new URL("../expo/index.js", import.meta.url), "utf8");
  const explore = readFileSync(new URL("../expo/Explore.js", import.meta.url), "utf8");
  const exerciseLibrary = readFileSync(
    new URL("../expo/NativeExerciseLibrary.js", import.meta.url),
    "utf8",
  );
  assert.match(panel, /spotlightAreaHits\(actualResults, area\)/);
  assert.match(
    panel,
    /if \(resultLease\.current\(\)\) onOpen\(action\.route, action\.tool \?\? action\.alarmTime\)/,
  );
  assert.match(panel, /current: \(\) => lease\.current\(\) && queryScope\.current === issuedQuery/);
  assert.match(library, /availableRoutes=\{names\}/);
  assert.match(
    library,
    /!modalCurrent\(\) \|\| handoffCommitted\.current \|\| !allowed\.has\(id\)/,
  );
  assert.match(library, /issuedModal === spotlightGeneration\.current/);
  assert.match(library, /closeSpotlight\(\);\s+go\(id, tool\);/);
  // The actual exercise route now renders the Web-derived library, not the old
  // Explore accordion. A Spotlight handoff cannot start an exercise itself.
  assert.doesNotMatch(explore, /export const pages = \["Übungen",/);
  assert.match(shell, /page === "Übungen" && \(\s*<NativeExerciseLibrary/);
  assert.match(exerciseLibrary, /const \[exercise, choose\] = useState\(null\)/);
  assert.match(exerciseLibrary, /start=\{\(\) => startExercise\(model.next\)\}/);
  assert.match(exerciseLibrary, /start=\{\(\) => startExercise\(exercise\)\}/);
  assert.match(exerciseLibrary, /onPress=\{start\}/);
  assert.match(
    exerciseLibrary,
    /startExercise=\{\(entry\) => \{\s*if \(current\(\) && data\?\.exercises.includes\(entry\)\) choose\(entry\);/,
  );
  assert.match(exerciseLibrary, /\{exercise && \(\s*<Workout/);
  assert.match(shell, /page === "Werkzeuge" && \(\s*<NativeToolsApp/);
  assert.match(shell, /page === "Programme" && <Programs/);
  assert.match(shell, /page === "Nexus" && \(\s*<NexusInbox/);
  const nexus = readFileSync(new URL("../expo/NexusInbox.js", import.meta.url), "utf8");
  assert.match(nexus, /"Neuen Chat starten", \(\) => show\(!adding\)/);
  assert.match(nexus, /adding && <NewChat uid=\{uid\} open=\{select\}/);
});

test("native Spotlight JSX retains selected tabs, clear and route/owner/modal boundaries", () => {
  const script = fileURLToPath(new URL("./native-spotlight-results-render.cjs", import.meta.url));
  const result = execFileSync(process.execPath, [script], { encoding: "utf8", timeout: 20_000 });
  assert.match(
    result,
    /Native Spotlight actual JSX category, action, clear, stale account and modal leases passed/,
  );
});
