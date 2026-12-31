import assert from "node:assert/strict";
import { test } from "node:test";
import {
  islandClock,
  islandPart,
  justEnded,
  openDuel,
  workoutItem,
  readRunning,
  readWaiting,
  isIslandItemOnPage,
} from "../src/lib/island";
import { getAloOwner, setAloOwner } from "../src/lib/alo-store";
import { DEFAULT_SPACES, parseSpaces, SPACES, spaceAt, spaceScope } from "../src/lib/spaces";
import { frontTurn, looksAt, nextLook, ORBITS, placeOf, PLANETS, TILT } from "../src/lib/universe";
import {
  createWorkoutSession,
  finishWorkoutSet,
  pauseWorkout,
  startWorkoutSet,
} from "../src/lib/workout-session";

test("a space is on by hand or by the time of the day", () => {
  const at = (time: string) => new Date(`2026-06-${time}:00`);
  assert.equal(spaceAt(DEFAULT_SPACES, at("01T08:00")), null);
  assert.equal(spaceAt({ ...DEFAULT_SPACES, chosen: "gym" }, at("01T08:00")), "gym");
  const auto = { ...DEFAULT_SPACES, chosen: "gym" as const, auto: true };
  // The 1st of June 2026 is a Monday, the 6th a Saturday.
  assert.equal(spaceAt(auto, at("01T03:00")), "night");
  assert.equal(spaceAt(auto, at("01T07:00")), "school");
  assert.equal(spaceAt(auto, at("06T09:00")), null);
  assert.equal(spaceAt(auto, at("06T15:30")), "gym");
  assert.equal(spaceAt(auto, at("01T18:00")), "gaming");
  assert.equal(spaceAt(auto, at("01T23:59")), "night");
});

test("damaged settings of the spaces fall back piece by piece", () => {
  assert.deepEqual(parseSpaces(null), DEFAULT_SPACES);
  assert.deepEqual(parseSpaces("{"), DEFAULT_SPACES);
  const read = parseSpaces('{"chosen":"beach","auto":1,"starts":{"gym":99999,"night":60}}');
  assert.equal(read.chosen, null);
  assert.equal(read.auto, false);
  assert.deepEqual(read.starts, { ...DEFAULT_SPACES.starts, night: 60 });
});

test("each space has its own arrangement and leaves the own overview alone", () => {
  const scopes = Object.keys(SPACES).map((id) => spaceScope("u", id as keyof typeof SPACES));
  assert.equal(new Set([...scopes, "home:u"]).size, 5);
  for (const { layout } of Object.values(SPACES))
    assert.equal(new Set(layout.map(({ id }) => id)).size, layout.length);
});

test("the island names the set that is on and counts a break down", () => {
  const plan = { sets: 3, reps: 10, restSeconds: 60, title: "Mein & Plan" };
  const ready = createWorkoutSession(plan, 0, "a");
  assert.equal(workoutItem("pushup", ready, 0), null);
  const active = startWorkoutSet(ready, 1000);
  assert.equal(workoutItem("pushup", active, 2000)?.detail, "Satz 1 von 3, aktiv");
  assert.equal(
    workoutItem("pushup", pauseWorkout(active, 3000), 4000)?.detail,
    "Satz 1 von 3, angehalten",
  );
  const resting = finishWorkoutSet(active, 5000);
  const item = workoutItem("pushup", resting, 6000)!;
  assert.equal(item.detail, "Satz 2 von 3, Pause");
  assert.equal(item.clock?.down, true);
  assert.deepEqual(item.go, {
    href: "/workout/pushup?sets=3&rest_s=60&reps=10&title=Mein+%26+Plan",
  });
  const expired = workoutItem("pushup", resting, 10 ** 7)!;
  assert.equal(expired.clock, undefined);
  assert.equal(expired.detail, "Satz 2 von 3, Pause beendet");
  assert.equal(isIslandItemOnPage(item, "/workout/pushup"), true);
  assert.equal(isIslandItemOnPage(item, "/workout/squat"), false);
  assert.equal(isIslandItemOnPage(item, "/ai"), false);
  assert.equal(isIslandItemOnPage({ ...item, go: { tool: "race" } }, "/workout/pushup"), false);
  assert.equal(islandClock({ at: 61_000, down: true }, 500), "1:01");
  assert.equal(islandClock({ at: 0, down: false }, 3_725_000), "1:02:05");
  assert.equal(islandClock({ at: 0, down: true }, 5000), "0:00");
});

test("a duel only waits while the own one is still open", () => {
  const row = (who: string, day = "2026-06-01") => ({
    id: who,
    kind: "duel" as const,
    day,
    scores: [1, 2, 3, 4],
    who,
  });
  assert.deepEqual(openDuel([row("Mia"), row("Mia"), row("Tom", "2026-05-31")], "2026-06-01"), [
    "Mia",
  ]);
  assert.deepEqual(openDuel([row("Mia"), row("")], "2026-06-01"), []);
});

test("every planet stays inside the picture, whichever way it is turned", () => {
  for (let turn = 0; turn < 360; turn += 5)
    for (const tilt of [TILT.min, TILT.first, TILT.max])
      for (let orbit = 0; orbit < ORBITS.length; orbit++) {
        const { x, y } = placeOf(orbit, 0, turn, tilt);
        assert.ok(Math.abs(x) <= 1.05 && Math.abs(y) <= 1.05, `${orbit} ${turn} ${tilt} ${x} ${y}`);
      }
  for (const { at, orbit } of PLANETS) {
    const front = placeOf(orbit, at, frontTurn(at), TILT.first);
    assert.ok(Math.abs(front.x) < 1e-9 && front.near > 0);
  }
  // Nobody shares a place on an orbit.
  assert.equal(new Set(PLANETS.map(({ orbit, at }) => `${orbit} ${at}`)).size, PLANETS.length);
});

test("a planet gets one look after the other", () => {
  assert.equal(looksAt(1).length, 0);
  assert.equal(nextLook(1)?.name, "Ring");
  assert.equal(looksAt(6).length, 2);
  assert.equal(nextLook(20), undefined);
});

test("Island never reads local activity or stale modes for a different account", () => {
  const before = getAloOwner();
  try {
    setAloOwner("current-member");
    assert.deepEqual(readRunning("other-member", new Set(["agent", "code"] as const)), []);
    assert.deepEqual(readWaiting("other-member", "2026-12-31"), []);
  } finally {
    setAloOwner(before);
  }
});

test("the ring of the island only shows what is really counted", () => {
  const go = { workspace: "today" } as const;
  const focus = { id: "focus", kind: "focus", label: "Fokus", detail: "", go } as const;
  const clock = { at: 10_000, down: true, all: 20_000 };
  assert.equal(islandPart(focus, 0), null);
  assert.equal(islandPart({ ...focus, clock }, 5_000), 0.25);
  assert.equal(islandPart({ ...focus, clock: { ...clock, at: 90_000 } }, 0), 1);
  assert.equal(islandPart({ ...focus, done: 0.5, clock: { at: 0, down: false } }, 9), 0.5);
});

test("the island only announces an end that came by itself", () => {
  const go = { workspace: "today" } as const;
  const clock = { at: 10_000, down: true };
  const focus = { id: "focus", kind: "focus", label: "Fokus", detail: "", clock, go } as const;
  const agent = { id: "agent", kind: "agent", label: "Mira arbeitet", detail: "", go } as const;
  assert.equal(justEnded([focus], [], 9_000), null);
  assert.equal(justEnded([focus], [], 10_500)?.label, "Fokuszeit ist um");
  assert.equal(justEnded([focus, agent], [focus], 9_000)?.label, "Auftrag beendet");
  assert.equal(justEnded([focus], [focus, agent], 10_500), null);
});
