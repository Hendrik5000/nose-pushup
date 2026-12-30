import assert from "node:assert/strict";
import { test } from "node:test";
import { battleResult } from "../src/lib/battle-result";
import { hasKnownPodium, personTurn, podiumFits, standingOf, unitFor } from "../src/lib/standings";

const list = (...values: (number | null)[]) =>
  values.map((value, index) => ({ id: `p${index}`, name: `Person ${index}`, value }));

test("my place names the distance to the next one, taken only from the list", () => {
  const people = list(100, 80, 60);
  assert.deepEqual(standingOf(people, "p2"), {
    place: 3,
    kind: "chase",
    gap: 20,
    other: people[1],
    share: 0.75,
  });
  const first = standingOf(people, "p0")!;
  assert.deepEqual([first.kind, first.gap, first.other?.id], ["lead", 20, "p1"]);
  assert.equal(standingOf(list(5, 5), "p1")?.kind, "level");
  assert.equal(standingOf(list(5), "p0")?.kind, "alone");
});

test("without a known number nothing is claimed", () => {
  assert.equal(standingOf(list(5, 4), "somebody"), null);
  assert.equal(standingOf(list(5, null), "p1"), null);
  assert.equal(standingOf(list(null, 4), "p1")?.kind, "unknown");
  assert.equal(standingOf(list(4, null), "p0")?.kind, "unknown");
  assert.equal(standingOf(list(4, 5), "p0")?.kind, "unknown");
  assert.equal(standingOf(list(NaN), "p0"), null);
  assert.equal(hasKnownPodium(list(10, 5, 0)), true);
  assert.equal(hasKnownPodium(list(10, 5, null)), false);
  assert.equal(hasKnownPodium(list(null, null, null)), false);
  // Everybody at zero is level, and a share never leaves its bar.
  assert.equal(standingOf(list(0, 0), "p1")?.kind, "level");
  assert.equal(standingOf(list(-5, -10), "p1")?.share, 0);
});

test("one is not many", () => {
  assert.equal(unitFor(1, ["Sieg", "Siege"]), "Sieg");
  assert.equal(unitFor(0, ["Sieg", "Siege"]), "Siege");
});

test("a person keeps their colour and people differ", () => {
  assert.equal(personTurn("a-b-c"), personTurn("a-b-c"));
  const turns = new Set(
    Array.from({ length: 40 }, (_, index) => personTurn(`${index}-6f1c-4d7e-${index * 7}`)),
  );
  assert.ok(turns.size >= 8, `${turns.size} colours`);
  for (const turn of turns) assert.ok(turn >= 0 && turn < 360);
});

test("a finished battle without a winner is a draw, not a defeat", () => {
  const battle = { status: "finished", winner_id: null as string | null };
  assert.equal(battleResult(battle, "me"), "draw");
  assert.equal(battleResult({ ...battle, winner_id: "me" }, "me"), "won");
  assert.equal(battleResult({ ...battle, winner_id: "you" }, "me"), "lost");
  assert.equal(battleResult({ status: "active", winner_id: null }, "me"), "running");
});

test("three names stand side by side only where their words fit", () => {
  const named = (...names: string[]) => names.map((name) => ({ name }));
  assert.equal(podiumFits(named("Mia Sommerfeld-Rautenberg", "Alex", "Jonas")), true);
  assert.equal(podiumFits(named("Alex", "Jonas")), false);
  const long = "Donaudampfschifffahrt";
  assert.equal(podiumFits(named(long, long, "Jonas")), false);
});
