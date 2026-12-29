import assert from "node:assert/strict";
import test from "node:test";
import {
  compareCompletedTrainingWeeks,
  personalTrainingSuggestion,
  addPersonalExercise,
  savePersonalRoutine,
  readPersonalTraining,
  removePersonalExercise,
  routineStep,
  miraRoutineDraft,
  saveMiraRoutine,
} from "../src/lib/alo-personal-training.ts";
import { getAloOwner, getAloOwnerEpoch, setAloOwner } from "../src/lib/alo-store.ts";
const row = (id: string, date: string, count: number, exercise_id = "pushup") => ({
  id,
  created_at: new Date(date + "T12:00:00").toISOString(),
  count,
  exercise_id,
});
test("compare only same exercise and full calendar weeks; unknown data remains missing", () => {
  const now = new Date(2026, 11, 28, 12);
  const rows = [
    row("a", "2026-12-22", 10),
    row("b", "2026-12-15", 4),
    row("c", "2026-12-22", 300, "plank"),
    row("d", "2026-12-28", 20),
    row("a", "2026-12-22", 10),
  ];
  const result = compareCompletedTrainingWeeks(rows, "pushup", "reps", now);
  assert.equal(result.current.total, 10);
  assert.equal(result.previous.total, 4);
  assert.equal(compareCompletedTrainingWeeks([], "pushup", "reps", now).current.total, null);
});
test("suggestions require documented examples and do not push beyond smallest or chosen goal", () => {
  const now = new Date(2026, 11, 28, 12);
  assert.equal(
    personalTrainingSuggestion([row("a", "2026-12-22", 12)], "pushup", "reps", 30, now),
    null,
  );
  const rows = [row("a", "2026-12-22", 12), row("b", "2026-12-23", 8)];
  assert.equal(personalTrainingSuggestion(rows, "pushup", "reps", 30, now)?.suggestion, 8);
  assert.equal(personalTrainingSuggestion(rows, "pushup", "reps", 10, now)?.suggestion, null);
});
test("personal exercises/superset persist in local owner store, sequence and pause, preserving old plan snapshots", () => {
  const old = globalThis.window,
    owner = getAloOwner();
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
      dispatchEvent: () => true,
    },
    configurable: true,
    writable: true,
  });
  try {
    setAloOwner("one");
    const epoch = getAloOwnerEpoch();
    const aiPlan = { title: "Technik", exercise_id: "plank", sets: 2, reps: 15, rest_s: 60 };
    assert.equal(miraRoutineDraft(aiPlan)?.moves[0].unit, "seconds");
    assert.equal(miraRoutineDraft({ ...aiPlan, exercise_id: "unknown" }), null);
    assert.equal(saveMiraRoutine("one", epoch, aiPlan), "saved");
    assert.equal(saveMiraRoutine("one", epoch, aiPlan), "exists");
    const ex = addPersonalExercise("one", epoch, {
      name: "Eigene Übung",
      unit: "seconds",
      muscle: "Rumpf",
    }).exercises[0];
    const plan = savePersonalRoutine("one", epoch, {
      name: "Serie",
      rounds: 2,
      restSeconds: 60,
      moves: [
        { exerciseId: ex.id, name: ex.name, unit: ex.unit, target: 10 },
        { exerciseId: "pushup", name: "Liegestütze", unit: "reps", target: 5 },
      ],
    }).routines.find((r) => r.name === "Serie")!;
    assert.equal(routineStep(plan, 0)?.restAfter, false);
    assert.equal(routineStep(plan, 1)?.restAfter, true);
    assert.equal(routineStep(plan, 2)?.round, 2);
    assert.equal(routineStep(plan, 4), null);
    removePersonalExercise("one", epoch, ex.id);
    assert.equal(
      readPersonalTraining("one", epoch).routines.find((r) => r.name === "Serie")?.moves[0].name,
      "Eigene Übung",
    );
    setAloOwner("two");
    assert.deepEqual(readPersonalTraining("two", getAloOwnerEpoch()), {
      exercises: [],
      routines: [],
    });
    setAloOwner("one");
    assert.throws(() => readPersonalTraining("one", epoch));
  } finally {
    setAloOwner(owner);
    Object.defineProperty(globalThis, "window", { value: old, configurable: true, writable: true });
  }
});
