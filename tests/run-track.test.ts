import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addFix,
  averagePace,
  breakTrack,
  currentPace,
  drawRoute,
  emptyTrack,
  expectedTime,
  formatPace,
  formatRunTime,
  kilometreSplits,
  metresBetween,
  pathPieces,
  readPath,
  roughTime,
  runBests,
  runWeeks,
  scaleBar,
  thinPath,
  type RunPoint,
  type RunSummary,
  type RunTrack,
} from "../src/lib/run-track.ts";
import {
  readRunDraft,
  readUnsavedRun,
  writeRunDraft,
  writeUnsavedRun,
} from "../src/lib/run-draft.ts";

const HOME = { lat: 52.5, lon: 13.4 };
const METRE = 180 / Math.PI / 6_371_000;
const at = (x: number, y: number) => ({
  lat: HOME.lat + y * METRE,
  lon: HOME.lon + (x * METRE) / Math.cos((HOME.lat * Math.PI) / 180),
});

/** The same numbers on every run of the tests. */
function dice(seed: number) {
  let state = seed;
  const next = () => (state = (state * 1_664_525 + 1_013_904_223) >>> 0) / 4_294_967_296;
  return () => Math.sqrt(-2 * Math.log(next() + 1e-12)) * Math.cos(2 * Math.PI * next());
}

/** Runs along `way` with a fix each second. The error of a phone drifts slowly and jitters a bit. */
function run(
  way: (metres: number) => [number, number],
  { metres = 5000, speed = 2.8, drift = 4, jitter = 1, seed = 1, start = emptyTrack(), from = 0 },
): RunTrack {
  const roll = dice(seed);
  const keep = Math.exp(-1 / 40);
  const push = drift * Math.sqrt(1 - keep * keep);
  let [dx, dy] = [roll() * drift, roll() * drift];
  let track = start;
  for (let second = 0; second * speed <= metres; second++) {
    const [x, y] = way(second * speed);
    dx = keep * dx + push * roll();
    dy = keep * dy + push * roll();
    const place = at(x + dx + roll() * jitter, y + dy + roll() * jitter);
    const now = from + second * 1000;
    track = addFix(track, { ...place, accuracy: drift + jitter, t: 1e12 + now }, now);
  }
  return track;
}
const straight = (metres: number): [number, number] => [metres, 0];
const lap = (metres: number): [number, number] => {
  const radius = 400 / (2 * Math.PI);
  return [radius * Math.cos(metres / radius), radius * Math.sin(metres / radius)];
};
const block = (metres: number): [number, number] => {
  const along = metres % 400;
  if (along < 100) return [along, 0];
  if (along < 200) return [100, along - 100];
  return along < 300 ? [300 - along, 100] : [0, 400 - along];
};

test("a run is measured as long as it is, straight on, on a track and around the block", () => {
  for (const [name, way] of Object.entries({ straight, lap, block })) {
    const results = [1, 2, 3, 4, 5, 6].map((seed) => run(way, { seed }).distance);
    const mean = results.reduce((sum, value) => sum + value) / results.length;
    // Averaging the positions, as Alo did before, came out 6 % short on a track and 13 % here.
    assert.ok(Math.abs(mean / 5000 - 1) < 0.035, `${name}: ${Math.round(mean)} m`);
  }
});

test("standing at a crossing hardly adds anything", () => {
  const track = run(() => [0, 0], { metres: 336, seed: 3 });
  assert.ok(track.distance < 45, `${Math.round(track.distance)} m in two minutes`);
});

test("poor positions and jumps are left out, a wrong first position is given up", () => {
  let track = run(straight, { metres: 280, drift: 0, jitter: 0 });
  const before = track.distance;
  assert.ok(Math.abs(before - 280) < 12);
  const t = track.estimate!.t;
  assert.equal(addFix(track, { ...at(300, 0), accuracy: 60, t: t + 1000 }, 101_000), track);
  assert.equal(addFix(track, { ...at(300, 0), accuracy: 5, t }, 100_000), track);
  track = addFix(track, { ...at(4000, 0), accuracy: 5, t: t + 1000 }, 101_000);
  assert.equal(track.distance, before);
  // The positions stay there, so the ones before were wrong. The way between was not run.
  for (let second = 2; second < 12; second++)
    track = addFix(
      track,
      { ...at(4000 + 3 * second, 0), accuracy: 5, t: t + second * 1000 },
      (100 + second) * 1000,
    );
  assert.ok(track.distance - before < 30, `${track.distance - before} m`);
  assert.equal(pathPieces(track.points).length, 2);
});

test("the way during a break does not count", () => {
  const first = run(straight, { metres: 1400, drift: 0, jitter: 0 });
  const second = run((metres) => [5000 + metres, 0], {
    metres: 1400,
    drift: 0,
    jitter: 0,
    start: breakTrack(first),
    from: 500_000,
  });
  assert.ok(Math.abs(second.distance - 2800) < 30, `${second.distance} m`);
  assert.deepEqual(
    pathPieces(second.points).map((piece) => piece.length > 50),
    [true, true],
  );
  assert.equal(drawRoute(second.points, { width: 300, height: 200, padding: 20 })!.lines.length, 2);
  // A break before the first position is none.
  assert.equal(breakTrack(emptyTrack()).broken, false);
});

const even = (metres: number, pace: (metres: number) => number): RunPoint[] => {
  let e = 0;
  return Array.from({ length: metres / 10 + 1 }, (_, index) => {
    if (index) e += pace(index * 10) / 100;
    return { ...at(index * 10, 0), t: 1e12 + e, d: index * 10, e };
  });
};

test("every kilometre gets its time, the rest only when it is long enough to say something", () => {
  const points = even(2600, (metres) => (metres <= 1000 ? 300_000 : 330_000));
  const splits = kilometreSplits(points, { distance_m: 2600, duration_ms: points.at(-1)!.e! });
  assert.deepEqual(
    splits.map(({ km, metres, ms, pace }) => [km, metres, Math.round(ms), Math.round(pace)]),
    [
      [1, 1000, 300_000, 300_000],
      [2, 1000, 330_000, 330_000],
      [3, 600, 198_000, 330_000],
    ],
  );
  const short = even(1050, () => 300_000);
  assert.equal(kilometreSplits(short, { distance_m: 1050, duration_ms: 315_000 }).length, 1);
  assert.deepEqual(
    kilometreSplits(
      even(900, () => 300_000),
      { distance_m: 900, duration_ms: 1 },
    ),
    [],
  );
  // Runs from before have no distances in their route. Nothing is made up for them.
  const old = points.map(({ lat, lon, t }) => ({ lat, lon, t }));
  assert.deepEqual(kilometreSplits(old, { distance_m: 2600, duration_ms: 828_000 }), []);
});

test("a long run keeps its whole route, not only the end", () => {
  const points = even(30_000, () => 300_000);
  points[1700].s = 1;
  const kept = thinPath(points);
  assert.ok(kept.length <= 500 && kept.length > 450, `${kept.length} points`);
  assert.equal(kept[0], points[0]);
  assert.equal(kept.at(-1), points.at(-1));
  assert.ok(kept.includes(points[1699]) && kept.includes(points[1700]));
  const run = { distance_m: 30_000, duration_ms: 9_000_000 };
  const splits = kilometreSplits(kept, run);
  assert.equal(splits.length, 30);
  assert.ok(splits.every(({ ms }) => Math.abs(ms - 300_000) < 100));
  assert.equal(thinPath(points.slice(0, 500)).length, 500);
});

test("the pace of now follows the last metres and stops with the runner", () => {
  const points = even(1000, (metres) => (metres <= 700 ? 360_000 : 300_000));
  const elapsed = points.at(-1)!.e!;
  assert.equal(Math.round(currentPace(points, elapsed)!), 300_000);
  assert.equal(currentPace(points, elapsed + 30_000), null);
  assert.equal(currentPace(points.slice(0, 3), points[2].e!), null);
  assert.equal(currentPace([], 0), null);
  assert.equal(averagePace({ distance_m: 5, duration_ms: 9000 }), null);
  assert.equal(formatPace(averagePace({ distance_m: 5000, duration_ms: 1_535_000 })), "5:07");
  assert.equal(formatPace(299_600), "5:00");
  assert.equal(formatPace(null), "–");
  assert.equal(formatPace(9e9), "–");
  assert.equal(formatRunTime(65_900), "01:05");
  assert.equal(formatRunTime(3_725_000), "1:02:05");
});

test("a saved route is only believed where it makes sense", () => {
  assert.deepEqual(readPath(null), []);
  assert.deepEqual(readPath("path"), []);
  assert.deepEqual(
    readPath([
      { lat: 1, lon: 2, t: 3, d: 4, e: 5, s: 1, x: "?" },
      { lat: 1, lon: 2, t: 3, d: 4 },
      { lat: 91, lon: 2, t: 3 },
      { lat: "1", lon: 2, t: 3 },
      null,
    ]),
    [
      { lat: 1, lon: 2, t: 3, d: 4, e: 5, s: 1 },
      { lat: 1, lon: 2, t: 3 },
    ],
  );
});

test("the drawing is true to scale, north up, with a mark for each kilometre", () => {
  const points = even(2000, () => 300_000);
  const box = { width: 360, height: 220, padding: 20 };
  const drawing = drawRoute(points, box)!;
  assert.deepEqual(drawing.start, { x: 20, y: 44 });
  assert.deepEqual(drawing.end, { x: 340, y: 44 });
  assert.deepEqual(
    drawing.marks.map(({ km, x }) => [km, x]),
    [
      [1, 180],
      [2, 340],
    ],
  );
  // Straight to the east needs no height, one to the north all of it.
  assert.equal(drawing.height, 88);
  const bar = scaleBar(drawing);
  assert.equal(bar.metres, 500);
  assert.ok(Math.abs(bar.pixels - 80) < 0.5);
  const north = drawRoute(
    [at(0, 0), at(0, 400)].map((place) => ({ ...place, t: 0 })),
    box,
  )!;
  assert.ok(north.end.y < north.start.y && north.end.x === north.start.x);
  assert.equal(north.height, 220);
  assert.equal(drawRoute(points.slice(0, 1), box), null);
  assert.equal(drawRoute([points[0], points[0]], box), null);
  assert.ok(Math.abs(metresBetween(at(0, 0), at(30, 40)) - 50) < 0.01);
});

const saved = (created_at: string, distance_m: number, duration_ms: number): RunSummary => ({
  id: created_at,
  created_at,
  distance_m,
  duration_ms,
  calories: 0,
});

test("weeks start on Monday and count only their own runs", () => {
  // A Wednesday.
  const now = new Date(2026, 6, 15, 12);
  const day = (month: number, date: number, hour = 12) =>
    new Date(2026, month, date, hour).toISOString();
  const weeks = runWeeks(
    [
      saved(day(6, 13, 0), 5000, 1_500_000),
      saved(day(6, 15), 3000, 900_000),
      saved(day(6, 12, 23), 8000, 2_400_000),
      saved(day(2, 1), 9000, 2_700_000),
    ],
    8,
    now,
  );
  assert.equal(weeks.length, 8);
  assert.deepEqual(weeks.at(-1), {
    start: new Date(2026, 6, 13),
    metres: 8000,
    ms: 2_400_000,
    runs: 2,
  });
  assert.equal(weeks.at(-2)!.metres, 8000);
  assert.equal(
    weeks.reduce((sum, week) => sum + week.runs, 0),
    3,
  );
});

test("a sprint over a few metres is not the best pace", () => {
  const runs = [saved("a", 400, 60_000), saved("b", 5000, 1_500_000), saved("c", 9000, 3_000_000)];
  const { farthest, fastest } = runBests(runs);
  assert.equal(farthest?.id, "c");
  assert.equal(fastest?.id, "b");
  assert.deepEqual(runBests([]), { farthest: null, fastest: null });
  assert.equal(runBests(runs.slice(0, 1)).fastest, null);
});

function memory(full = false) {
  const entries = new Map<string, string>();
  return {
    entries,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (full) throw new Error("QuotaExceededError");
      entries.set(key, value);
    },
    removeItem: (key: string) => void entries.delete(key),
  };
}

test("an open run survives a reload, for its own account and the same day", () => {
  const store = memory();
  const points = even(100, () => 300_000);
  const draft = { startedAt: 1e12, elapsed: 30_000, distance: 100, points, goal: 5 };
  writeRunDraft("one", draft, store);
  assert.deepEqual(readRunDraft("one", 1e12 + 60_000, store), draft);
  assert.equal(readRunDraft("two", 1e12 + 60_000, store), null);
  assert.equal(readRunDraft("one", 1e12 + 13 * 3_600_000, store), null);
  writeRunDraft("one", null, store);
  assert.equal(store.entries.size, 0);
  store.setItem([...(writeRunDraft("one", draft, store), store.entries.keys())][0], "{broken");
  assert.equal(readRunDraft("one", 1e12, store), null);
  // A full device must not end the run.
  assert.doesNotThrow(() => writeRunDraft("one", draft, memory(true)));
  assert.equal(readRunDraft("one", 1e12, null), null);
});

test("a finished run waits on the device until it is saved", () => {
  const store = memory();
  const run = {
    id: "9b2e",
    created_at: "2026-07-15T10:00:00.000Z",
    user_id: "one",
    distance_m: 5012,
    duration_ms: 1_500_000,
    calories: 380,
    path: even(100, () => 300_000),
  };
  writeUnsavedRun("one", run, store);
  assert.deepEqual(readUnsavedRun("one", store), run);
  assert.equal(readUnsavedRun("two", store), null);
  writeUnsavedRun("one", { ...run, user_id: "two" }, store);
  assert.equal(readUnsavedRun("one", store), null);
});

test("the time for a goal comes from one's own longer runs, or there is none", () => {
  const run = (distance_m: number, minutes: number): RunSummary => ({
    id: `${distance_m}`,
    distance_m,
    duration_ms: minutes * 60_000,
    calories: 0,
    created_at: "2026-12-01T10:00:00Z",
  });
  assert.equal(expectedTime([], 5), null);
  // A few metres across the street say nothing about five kilometres.
  assert.equal(expectedTime([run(200, 1)], 5), null);
  assert.equal(expectedTime([run(5000, 30)], 0), null);
  assert.equal(expectedTime([run(5000, 30), run(3000, 18), run(300, 9)], 10), 3_600_000);
  // Only the last five count.
  const recent = Array.from({ length: 5 }, () => run(2000, 10));
  assert.equal(expectedTime([...recent, run(9000, 900)], 2), 600_000);
  assert.equal(roughTime(28.8 * 60_000), "29 Minuten");
  assert.equal(roughTime(20_000), "1 Minute");
  assert.equal(roughTime(3_600_000), "1 Std.");
  assert.equal(roughTime(3_720_000), "1 Std. 2 Min.");
});
