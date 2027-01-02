import assert from "node:assert/strict";
import { watchPreview, saveWatchPreview } from "./native-watch-import.js";
const now = new Date(2026, 1, 1, 12);
const preview = (text) => watchPreview(text, now);
const { rows } = preview("\ufeffDatum;Schritte\r\n1.2.2026;1 250\r\n2026-02-02;0");
assert.deepEqual(rows, [
  { day: "2026-02-01", steps: 1250 },
  { day: "2026-02-02", steps: 0 },
]);
assert.deepEqual(preview("1250").rows, [rows[0]]);
assert.deepEqual(
  preview('{"date":"2026-02-01T22:00:00Z","activeCalories":300,"sleepHours":7.5}').rows,
  [{ day: rows[0].day, active_kcal: 300, sleep_min: 450 }],
);
assert.deepEqual(preview('{"stepCount":"1250"}').rows, [rows[0]]);
for (const text of [
  "",
  "{}",
  "[]",
  "2026-02-29,3",
  "20/10/26,12",
  "2026-02-01,1\n1.2.2026,3",
  "-1",
  "1\n2",
  "date,steps",
  "1234567",
  "1".repeat(131073),
  '{"steps":3,"stepCount":2}',
  '{"day":null,"steps":2}',
  '{"date":"2026-02-01Tbad","steps":2}',
  '{"steps":-4,"sleep_min":4}',
])
  assert.throws(() => preview(text), undefined, text.slice(0, 40));
const large = preview(
  Array.from(
    { length: 32 },
    (_, i) => new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10) + ",100",
  ).join("\n"),
);
assert.equal(large.omitted, 1);
assert.equal(large.rows.length, 31);
const writes = [];
let live = true,
  owner = "u";
const db = {
  auth: { getSession: async () => ({ data: { session: { user: { id: owner } } } }) },
  from(table) {
    assert.equal(table, "health_entries");
    return {
      upsert(row, options) {
        writes.push([row, options]);
        return {
          select: () => ({
            single: async () => (row.steps === 0 ? { error: true } : { data: { day: row.day } }),
          }),
        };
      },
    };
  },
};
const save = () => saveWatchPreview(db, "u", rows, () => live);
assert.deepEqual(await save(), { imported: [rows[0]], failed: [rows[1]] });
assert.deepEqual(writes[0], [
  { user_id: "u", source: "watch", ...rows[0] },
  { onConflict: "user_id,day", defaultToNull: false },
]);
owner = "b";
assert.deepEqual((await save()).failed, rows);
owner = "u";
const pending = save();
live = false;
await assert.rejects(pending);
await assert.rejects(save);
assert.equal(writes.length, 2);
console.log(
  "Watch CSV, JSON, validation, sparse writes, partial failures and account changes passed",
);
