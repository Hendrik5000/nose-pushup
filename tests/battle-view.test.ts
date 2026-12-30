import assert from "node:assert/strict";
import test from "node:test";
import { battleFormat, battleLead, battleTime, battleVerdict } from "../src/lib/battle-view";

test("a battle says what it is about", () => {
  assert.equal(
    battleFormat({ mode: "first_to", duration_s: 300, target_reps: 30 }),
    "Zuerst 30 Wiederholungen",
  );
  assert.equal(battleFormat({ mode: "sprint", duration_s: 30 }), "Sprint · 30 Sekunden");
  assert.equal(battleFormat({ mode: "endurance", duration_s: 180 }), "Ausdauer · 3 Minuten");
  assert.equal(battleFormat({ mode: "timed", duration_s: 60 }), "Zeitduell · 60 Sekunden");
  // Old battles have no format, and a word from elsewhere is no format either.
  assert.equal(battleFormat({ duration_s: 90 }), "Zeitduell · 90 Sekunden");
  assert.equal(
    battleFormat({ mode: "constructor", duration_s: 60, target_reps: 0 }),
    "Zeitduell · 60 Sekunden",
  );
});

test("the lead is told from my side", () => {
  assert.equal(battleLead(4, 4), "Gleichstand");
  assert.equal(battleLead(7, 4), "Du führst mit 3");
  assert.equal(battleLead(4, 7), "3 zurück");
});

test("the end is told in whole sentences, also for a single repetition", () => {
  assert.equal(battleVerdict(9, 9), "Ihr habt gleich viele Wiederholungen geschafft.");
  assert.equal(battleVerdict(10, 9), "Du hast eine Wiederholung mehr geschafft.");
  assert.equal(battleVerdict(12, 9), "Du hast 3 Wiederholungen mehr geschafft.");
  assert.equal(battleVerdict(9, 10), "Dir hat eine Wiederholung gefehlt.");
  assert.equal(battleVerdict(9, 12), "Dir haben 3 Wiederholungen gefehlt.");
});

test("the time left reads like a clock", () => {
  assert.deepEqual([0, 9, 60, 245].map(battleTime), ["0:00", "0:09", "1:00", "4:05"]);
});
