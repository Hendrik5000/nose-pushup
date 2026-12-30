import assert from "node:assert/strict";
import test from "node:test";
import { COACH_EXERCISE_IDS, coachWorkout, readLogged, reportDraft } from "../src/lib/coach-log.ts";

test("an exercise Alo does not know is never entered as push-ups", () => {
  for (const exercise_id of ["pullup", "other", "", undefined, "constructor", "toString"])
    assert.equal(coachWorkout({ exercise_id, count: 10 }), null);
  assert.deepEqual(coachWorkout({ exercise_id: "SQUAT", count: 12, duration_s: 30 }), {
    exercise_id: "squat",
    count: 12,
    duration_ms: 30_000,
  });
  for (const count of [undefined, null, -3, 0, 1.5, 501, 9_999, "12", NaN, Infinity])
    assert.equal(coachWorkout({ exercise_id: "pushup", count }), null);
  for (const duration_s of [null, -1, 0.5, 3601, "2", Infinity])
    assert.equal(coachWorkout({ exercise_id: "pushup", count: 12, duration_s }), null);
  assert.equal(coachWorkout({ exercise_id: { toString: null }, count: 12 }), null);
  assert.deepEqual(coachWorkout({ exercise_id: "plank", count: 500 }), {
    exercise_id: "plank",
    count: 500,
    duration_ms: 0,
  });
});

test("what was entered reads as a sentence, also from older chats", () => {
  assert.deepEqual(readLogged("Eingetragen: 15 × pushup"), {
    id: "pushup",
    text: "15 Liegestütze eingetragen",
  });
  assert.equal(readLogged("Geloggt: 1 × squat")?.text, "1 Kniebeuge eingetragen");
  assert.equal(readLogged("Geloggt: 60 × plank")?.text, "60 Sekunden Plank eingetragen");
  for (const other of ["", "Geloggt: 5 × constructor", "Etwas anderes"])
    assert.equal(readLogged(other), null);
});

test("the number is marked in every drafted report", () => {
  for (const id of COACH_EXERCISE_IDS) {
    const { text, from, to } = reportDraft(id);
    assert.match(text.slice(from, to), /^\d+$/);
    assert.match(text, /^Ich habe gerade \d+ .+ gemacht$/);
  }
});
