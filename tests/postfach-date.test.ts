import assert from "node:assert/strict";
import test from "node:test";
import {
  formatPostfachWhen,
  groupPostfachByDate,
  millisecondsUntilNextLocalDay,
  postfachDateGroup,
} from "../src/lib/postfach-date";

test("local day groups use calendar days across a year change, not rolling 24 hours", () => {
  const now = new Date(2027, 0, 1, 0, 10);
  const yesterday = new Date(2026, 11, 31, 23, 55).toISOString();
  assert.equal(postfachDateGroup(yesterday, now), "yesterday");
  assert.match(formatPostfachWhen(yesterday, now)?.display ?? "", /^Gestern · 23:55$/);
  assert.match(formatPostfachWhen(yesterday, now)?.detail ?? "", /31\.12\.2026/);
  assert.equal(postfachDateGroup(yesterday, new Date(2026, 11, 31, 22)), "today");
});

test("unknown dates sort last; group and time ordering do not mutate inputs", () => {
  const now = new Date(2026, 11, 22, 12);
  const older = {
    id: "older",
    createdAt: new Date(2026, 11, 20).toISOString(),
  };
  const unknown = { id: "unknown", createdAt: "invalid" };
  const today = {
    id: "today",
    createdAt: new Date(2026, 11, 22, 9).toISOString(),
  };
  const later = {
    id: "later",
    createdAt: new Date(2026, 11, 22, 11).toISOString(),
  };
  const items = [unknown, older, today, later];
  const grouped = groupPostfachByDate(items, now);
  assert.deepEqual(
    grouped.map((g) => [g.key, g.entries.map((e) => e.id)]),
    [
      ["today", ["later", "today"]],
      ["older", ["older"]],
      ["unknown", ["unknown"]],
    ],
  );
  assert.equal(items[0], unknown);
  assert.equal(formatPostfachWhen(unknown.createdAt, now), null);
});

test("timer targets next local midnight, including DST dates", () => {
  const now = new Date(2026, 9, 25, 0, 0);
  const then = new Date(now.getTime() + millisecondsUntilNextLocalDay(now));
  assert.equal(then.getDate(), 26);
  assert.equal(then.getHours(), 0);
  assert.equal(then.getMinutes(), 0);
});

test("future and invalid dates never masquerade as today and midnight reclassifies", () => {
  const before = new Date(2026, 11, 22, 23, 59, 59);
  const after = new Date(before.getTime() + millisecondsUntilNextLocalDay(before));
  const later = new Date(2026, 11, 23, 10).toISOString();
  const current = new Date(2026, 11, 22, 18).toISOString();
  assert.equal(postfachDateGroup(later, before), "future");
  assert.equal(postfachDateGroup(later, after), "today");
  assert.equal(postfachDateGroup(current, after), "yesterday");
  assert.equal(postfachDateGroup("", after), "unknown");
  assert.equal(formatPostfachWhen("", after), null);
  assert.match(formatPostfachWhen(later, after)?.detail ?? "", /23\.12\.2026/);
});
