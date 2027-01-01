import assert from "node:assert/strict";
import {
  healthPatch,
  importPatch,
  saveHealth,
  saveImport,
  loadHealth,
  healthWeek,
  healthWeeksBack,
  normalizedDay,
  localDay,
  averageMeasuredHealthValue,
} from "./health-data.ts";
const empty = { sleepHours: "", steps: "", weight: "", kcal: "" };
assert.throws(() => healthPatch(empty));
assert.throws(() => healthPatch({ ...empty, steps: "1,2" }));
assert.throws(() => healthPatch({ ...empty, sleepHours: "26" }));
assert.deepEqual(healthPatch({ ...empty, sleepHours: "7,5" }), { sleep_min: 450 });
assert.equal(normalizedDay("29.02.2024"), "2024-02-29");
assert.throws(() => normalizedDay("29.02.2025"));
assert.deepEqual(averageMeasuredHealthValue([0, null, 200, 600]), { count: 2, average: 400 });
assert.equal(healthWeek([], "2024-03-01", 0)[5].day, "2024-02-29");
assert.equal(healthWeeksBack([{ day: "2025-12-25" }], "2026-01-01"), 1);
const today = localDay();
const preview = { steps: 2200, active_kcal: 412, day: today, sleep_min: 430, user_id: "x" };
assert.deepEqual(importPatch(preview, ["steps", "user_id"], today), { steps: 2200 });
assert.throws(() => importPatch(preview, [], today));
assert.throws(() => importPatch(preview, ["steps"], "2000-01-01"));
const writes = [];
let records = Array.from({ length: 501 }, (_, n) => ({ day: "day-" + n }));
const db = {
  auth: { getSession: async () => ({ data: { session: { user: { id: "a" } } } }) },
  from(table) {
    return {
      select() {
        return this;
      },
      eq(k, v) {
        assert.equal(v, "a");
        return this;
      },
      order() {
        return this;
      },
      range: async (a, b) => ({ data: records.slice(a, b + 1) }),
      upsert(data, opts) {
        assert.equal(table, "health_entries");
        assert.equal(opts.onConflict, "user_id,day");
        writes.push(data);
        this.data = data;
        return this;
      },
      update(data) {
        writes.push(data);
        return this;
      },
      async single() {
        return table === "profiles" ? { error: true } : { data: this.data };
      },
    };
  },
};
assert.equal((await loadHealth(db, "a", () => true)).length, 501);
await assert.rejects(saveImport(db, "b", preview, ["steps"]));
await assert.rejects(saveHealth(db, "b", today, { ...empty, steps: "12" }));
assert.equal(writes.length, 0);
await saveImport(db, "a", preview, ["sleep_min"]);
assert.deepEqual(writes.pop(), {
  day: today,
  user_id: "a",
  source: "health_connect",
  sleep_min: 430,
});
const result = await saveHealth(db, "a", today, { ...empty, weight: "72,5" });
assert.equal(result.profileSaved, false);
assert.deepEqual(writes, [
  { day: today, user_id: "a", source: "manual", weight_kg: 72.5 },
  { weight_kg: 72.5 },
]);
console.log("Health import, session ownership, pagination, sparse writes and weekly stats passed");
