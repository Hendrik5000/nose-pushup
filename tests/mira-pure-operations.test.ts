import assert from "node:assert/strict";
import test from "node:test";
import { MIRA_PURE_OPERATIONS, runMiraPureOperation } from "../src/lib/mira-pure-operations.ts";

test("the public tools actually execute using their existing calculations", () => {
  const cases: Array<[string, unknown, RegExp]> = [
    ["calculate", { expression: "17 * 24" }, /408/],
    ["max_strength", { kg: 100, reps: 5 }, /116,67/],
    ["loads", { kg: 100, reps: 1 }, /1 Wdh.: 100 kg/],
    ["plates", { target: 100, bar: 20 }, /25 \+ 15 kg/],
    ["warmup", { exercise: "pushup" }, /Arme kreisen/],
    ["grade_average", { system: "grades", values: [2, 4], weights: [1, 1] }, /3/],
    ["needed_grade", { system: "grades", values: [3], weights: [1], goal: 2, weight: 1 }, /1/],
    ["race_splits", { kind: "home", partSeconds: [120, 45, 122] }, /4:47/],
    ["countdown", { date: "2027-01-03", today: "2026-12-31" }, /3 Tage/],
    ["recipe_scale", { raw: "100 g Reis", from: 2, to: 4 }, /200 g Reis/],
    [
      "scoreboard",
      {
        names: ["Ada", "Bea"],
        rounds: [
          [4, 2],
          [1, 3],
        ],
      },
      /Ada: 5/,
    ],
    ["shopping_aisles", { items: ["Milch", "Brot"] }, /Milch/],
    ["flashcards", { text: "Hund: dog" }, /Hund: dog/],
    ["text_format", { mode: "uppercase", text: "Straße" }, /STRASSE/],
    [
      "free_spans",
      { lessons: [{ start: "08:00", end: "10:00" }], appointments: [] },
      /10:00 – 21:00/,
    ],
  ];
  assert.equal(cases.length, MIRA_PURE_OPERATIONS.length);
  for (const [operation, params, expected] of cases)
    assert.match(runMiraPureOperation(operation, params).output, expected, operation);
});

test("unknown operations, invalid input and extra fields cannot access user records", () => {
  for (const [operation, params] of [
    ["delete", { table: "profiles" }],
    ["calculate", { expression: "1/0" }],
    ["max_strength", { kg: 100, reps: 20 }],
    ["calculate", { expression: "2+2", owner: "another" }],
    ["countdown", { today: "2026-02-31", date: "2027-01-01" }],
    ["free_spans", { lessons: [{ start: "12:00", end: "11:00" }], appointments: [] }],
    ["grade_average", { system: "grades", values: [99], weights: [1] }],
  ] as const)
    assert.throws(() => runMiraPureOperation(operation, params));
});

test("operation limits and assumptions are explicit", () => {
  assert.throws(() =>
    runMiraPureOperation("scoreboard", {
      names: Array.from({ length: 13 }, (_, i) => "Person " + i),
      rounds: [],
    }),
  );
  assert.throws(() =>
    runMiraPureOperation("scoreboard", { names: ["Ada", "Bea"], rounds: [[1, 2, 3]] }),
  );
  assert.throws(() => runMiraPureOperation("flashcards", { text: "A: B\n".repeat(201) }));
  assert.throws(() =>
    runMiraPureOperation("recipe_scale", { raw: "9".repeat(400) + " g Reis", from: 1, to: 2 }),
  );
  const recipe = runMiraPureOperation("recipe_scale", {
    raw: "100 g Reis\n1/2 TL Salz",
    from: 2,
    to: 4,
  });
  assert.match(recipe.output, /200 g Reis/);
  assert.match(recipe.output, /1\/2 TL Salz/);
  assert.match(recipe.output, /andere Angaben bleiben unverändert/);
  assert.match(
    runMiraPureOperation("free_spans", {
      lessons: [],
      appointments: [{ time: "09:00" }],
    }).output,
    /Termine je 60 Minuten/,
  );
});
