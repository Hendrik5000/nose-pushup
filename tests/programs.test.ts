import assert from "node:assert/strict";
import test from "node:test";
import { dayFocus, dayPlan, programText, secondsLeft, setSize } from "../src/lib/programs";
import { wholeWords } from "../src/lib/whole-words";

const day = {
  id: "a",
  program_id: "p",
  day_index: 6,
  focus: "Push",
  exercise_id: "pushup",
  sets: 4,
  reps: 6,
  rest_s: 90,
  note: "Vierter Satz.",
};
const rest = { ...day, focus: "Rest", exercise_id: null, sets: 0, reps: 0, rest_s: 0, note: "" };

test("a day says what to do, in seconds for a plank and without a made-up number for a maximum", () => {
  assert.equal(dayPlan(day), "4\u00a0×\u00a06\u00a0Wdh.");
  assert.equal(dayPlan({ ...day, exercise_id: "plank", reps: 30 }), "4\u00a0×\u00a030\u00a0Sek.");
  assert.equal(dayPlan({ ...day, sets: 1, reps: 0 }), "1\u00a0×\u00a0Maximum");
  assert.equal(dayPlan(rest), "Pause");
  assert.deepEqual(setSize({ ...day, reps: 0 }), { value: "max", unit: "Wiederholungen" });
  assert.equal(dayFocus(rest), "Ruhetag");
});

test("the saved plan holds every day", () => {
  const program = {
    id: "p",
    title: "Starter",
    description: "Zwei Wochen.",
    weeks: 2,
    level: "",
    icon: "",
  };
  const text = programText(program, [day, rest]);
  assert.match(text, /^Starter\nZwei Wochen\.\nTag 6: Push, .*, 90 s Pause\. Vierter Satz\.\n/);
  assert.match(text, /Ruhetag, Pause\.$/);
});

test("a break ends on time after the page slept", () => {
  assert.equal(secondsLeft(90_000, 0), 90);
  assert.equal(secondsLeft(90_000, 89_100), 1);
  assert.equal(secondsLeft(90_000, 500_000), 0);
});

test("a hyphen inside a word does not break the line, a dash between words still does", () => {
  assert.equal(wholeWords("Pseudo Planche Push-Up"), "Pseudo Planche Push\u2011Up");
  assert.equal(wholeWords("Form - und 10-15"), "Form - und 10-15");
});
