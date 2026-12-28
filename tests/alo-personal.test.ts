import assert from "node:assert/strict";
import test from "node:test";
import { milestone, secondsLeft, reorder, validStep, nextStep } from "../src/lib/alo-milestones";
import { validMemory, annualMemories } from "../src/lib/alo-journal";
import { anniversary, periodRows } from "../src/lib/shared-period";
import { validApp, buildApp, type LocalApp } from "../src/lib/local-block-app";
test("background rest calculates from deadline and never shows negative time", () => {
  assert.equal(secondsLeft(30000, 28001), 2);
  assert.equal(secondsLeft(30000, 30000), 0);
  assert.equal(secondsLeft(30000, 80000), 0);
});
test("no award on first observation, downgrade, replay or corrupt marker", () => {
  assert.equal(milestone(null, 8).celebrate, false);
  assert.deepEqual(milestone("8", 9), { celebrate: true, highest: 9 });
  assert.deepEqual(milestone("9", 8), { celebrate: false, highest: 9 });
  assert.equal(milestone("9", 9).celebrate, false);
  assert.equal(milestone("invalid", 9).celebrate, false);
});
test("reorder retains every step and live training finishes after last set", () => {
  const a = { id: "a", sets: 2, target: 15, drill: "squat" } as const;
  const b = { id: "b", sets: 1, target: 30, drill: "plank" } as const;
  const plan = [a, b];
  assert.ok(validStep(a));
  assert.ok(!validStep({ ...a, sets: 0 }));
  assert.ok(!validStep({ ...a, drill: "__proto__" }));
  assert.deepEqual(reorder(plan, 0, -1), plan);
  assert.deepEqual(reorder(plan, 1, -1), [b, a]);
  assert.deepEqual(plan, [a, b]);
  assert.deepEqual(nextStep(plan, 0, 1), { index: 0, set: 2 });
  assert.deepEqual(nextStep(plan, 0, 2), { index: 1, set: 1 });
  assert.equal(nextStep(plan, 1, 1), null);
});
test("diary only accepts local image copies and real calendar dates", () => {
  const m = { id: "a", place: "Kiel", date: "2024-02-29", text: "Test", photo: "" };
  assert.ok(validMemory(m));
  assert.ok(!validMemory({ ...m, date: "2023-02-29" }));
  assert.ok(!validMemory({ ...m, photo: "https://example.test/a.jpg" }));
  assert.ok(!validMemory({ ...m, photo: "data:image/svg+xml,<svg/>" }));
  assert.deepEqual(
    annualMemories([m, { ...m, date: "2023-12-30" }, { ...m, date: "2024-05-01" }], "2024-04-30"),
    [m],
  );
});
test("ranking excludes hidden participants and out-of-range or duplicate days", () => {
  const d = { day: "2026-03-01", user_id: "a", sessions: 1, total_reps: 15 };
  const people = [{ id: "a" }, { id: "b" }];
  const rows = [d, d, { ...d, user_id: "x" }, { ...d, user_id: "b", day: "2026-02-28" }];
  assert.deepEqual(periodRows(people, rows, "sessions", "2026-03-01", "2026-03-01"), [
    { person: people[0], value: 1 },
  ]);
  assert.equal(periodRows(people, rows, "total_reps", "2026-03-01", "2026-03-01")[0].value, 15);
});
test("anniversary uses the accepted day, not the first year or future", () => {
  const now = new Date(2026, 1, 12, 12);
  assert.equal(anniversary(new Date(2024, 1, 12).toISOString(), now), 2);
  for (const d of [
    undefined,
    "bad",
    new Date(2026, 1, 12).toISOString(),
    new Date(2025, 1, 11).toISOString(),
  ])
    assert.equal(anniversary(d, now), null);
});
test("visual editor validates through the published schema and cannot create host actions", () => {
  const item: LocalApp = {
    id: "a",
    name: "Teepause",
    icon: "today",
    color: "mint",
    blocks: [{ type: "timer", text: "Pause", seconds: 60 }],
  };
  assert.ok(validApp(item));
  assert.equal(buildApp(item).blocks[0].type, "timer");
  for (const blocks of [
    [],
    [{ type: "action", text: "Open", seconds: 60 }],
    [{ type: "timer", text: "Test", seconds: 1 }],
  ])
    assert.ok(!validApp({ ...item, blocks }));
  assert.ok(!validApp({ ...item, color: "url(x)" }));
});

import { interestText, sharedInterests } from "../src/lib/shared-interests";
test("only explicit interests of the current peer in this direct chat are shown", () => {
  const record = {
    user_id: "b",
    conversation_id: "ab",
    room_id: null,
    content: interestText(["Yoga", "Wandern", "unknown"]),
  };
  assert.deepEqual(sharedInterests([record], "ab", "b"), ["Yoga", "Wandern"]);
  for (const message of [
    { ...record, user_id: "a" },
    { ...record, conversation_id: "bc" },
    { ...record, room_id: "team" },
    { ...record, content: "Laufen" },
    { ...record, content: record.content + ", secret" },
  ])
    assert.deepEqual(sharedInterests([message], "ab", "b"), []);
});
