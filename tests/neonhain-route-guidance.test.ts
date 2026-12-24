import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const html = readFileSync("private-game-preview/neonhain-city-drive.html", "utf8");
const functions = html.slice(
  html.indexOf("      function routeGuidanceFor("),
  html.indexOf("      function updatePersonalRoute("),
);
assert.ok(functions.includes("function routeGuidanceText"));
const { guide, text } = vm.runInNewContext(
  `${functions}\n({guide:routeGuidanceFor,text:routeGuidanceText})`,
) as {
  guide: (
    pose: { x: number; z: number },
    route: { x: number; z: number }[],
    destination: { x: number; z: number },
    direct?: boolean,
  ) => { kind: string; remaining: number; turnDistance: number | null } | null;
  text: (hint: unknown) => string;
};

test("actual route geometry produces right/left and remaining distance", () => {
  const start = { x: 0, z: 0 };
  const right = [
    { x: 0, z: 0 },
    { x: 0, z: -100 },
    { x: 80, z: -100 },
  ];
  const left = [
    { x: 0, z: 0 },
    { x: 0, z: -100 },
    { x: -80, z: -100 },
  ];
  const r = guide({ x: 0, z: -40 }, right, right[2])!;
  const l = guide(start, left, left[2])!;
  assert.equal(r.kind, "right");
  assert.equal(r.turnDistance, 60);
  assert.equal(r.remaining, 140);
  assert.match(text(r), /140 m · Rechts in 60 m/);
  assert.equal(l.kind, "left");
  assert.equal(l.turnDistance, 100);
});

test("straight, near, direct, duplicate and stale paths remain honest", () => {
  const start = { x: 0, z: 0 },
    end = { x: 0, z: 1000 };
  assert.equal(guide(start, [start, end], end)?.kind, "continue");
  assert.match(text(guide(start, [start, end], end)), /1,0 km/);
  assert.equal(guide({ x: 0, z: 995 }, [], end)?.kind, "near");
  assert.equal(guide(start, [], end, true)?.kind, "direct");
  assert.match(text(guide(start, [], end, true)), /Direktdistanz/);
  assert.equal(guide({ x: 40, z: 50 }, [start, end], end), null);
  assert.equal(guide(start, [start, start], end), null);
  assert.equal(guide(start, [start, { x: NaN, z: 0 }], end), null);
  assert.equal(text(null), "Eigene Route · Wird berechnet");
});

test("short turn-back, far turns and direct routes do not invent maneuvers", () => {
  const start = { x: 0, z: 0 },
    end = { x: 1, z: 0 };
  const hard = [start, { x: 0, z: 90 }, end];
  // Destination is near, so arrival hint wins over ambiguous loop.
  assert.equal(guide(start, hard, end)?.kind, "near");
  const u = [start, { x: 0, z: 120 }, { x: 10, z: 30 }];
  assert.equal(guide(start, u, u[2])?.kind, "turnaround");
  const far = [start, { x: 0, z: 400 }, { x: 100, z: 400 }];
  assert.equal(guide(start, far, far[2])?.kind, "continue");
  assert.equal(guide(start, far, far[2], true)?.kind, "direct");
});

test("a route ending at parking does not falsely announce destination arrival", () => {
  const end = { x: 0, z: 50 };
  const door = { x: 0, z: 100 };
  const hint = guide(end, [{ x: 0, z: 0 }, end], door);
  assert.equal(hint?.kind, "route-end");
  assert.match(text(hint), /Routenende · Ziel: 50 m Luftlinie/);
});
