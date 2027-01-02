import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  BODY_MAX_ROWS,
  bodyTrend,
  closestBodyPoint,
  validBodyRows,
  parseBodyValue,
  stepBodyValue,
  changeBodyRows,
  createBodyStore,
} from "./native-body.js";

const owner = "00000000-0000-4000-8000-000000000101",
  other = "00000000-0000-4000-8000-000000000102";
const newEntry = (day, cm = 80, part = "Bauch") => ({ day, cm, part, version: "" });
let rows = [];
rows = changeBodyRows(rows, newEntry("2026-12-01", 80), randomUUID());
rows = changeBodyRows(rows, newEntry("2026-12-03", 81), randomUUID());
rows = changeBodyRows(rows, newEntry("2026-12-05", 82), randomUUID());
rows = changeBodyRows(rows, newEntry("2026-12-05", 95, "Brust"), randomUUID());
assert(validBodyRows(rows));
assert.equal(bodyTrend(rows, "Bauch").length, 3);
assert.deepEqual(
  bodyTrend(rows, "Bauch").map(({ x, y }) => [x, y]),
  [
    [10, 118],
    [160, 66],
    [310, 14],
  ],
);
assert.equal(closestBodyPoint(bodyTrend(rows, "Bauch"), 150), 1);
assert.deepEqual(bodyTrend(rows, "Brust"), []);
assert.equal(parseBodyValue("79,5"), 79.5);
assert.equal(parseBodyValue("300"), 300);
for (const value of ["", "-5", "1e2", "301", "4.99", "80,123", "NaN", "80cm", " "])
  assert.equal(parseBodyValue(value), null);
assert.equal(stepBodyValue(299.8, 0.5), 300);
assert.equal(stepBodyValue(5, -0.5), 5);
assert.equal(stepBodyValue(null, 0.5), null);
assert.throws(() => changeBodyRows(rows, newEntry("2026-12-05"), randomUUID()));
assert.throws(() => changeBodyRows(rows, newEntry("2026-02-30"), randomUUID()));
assert.throws(() => changeBodyRows(rows, newEntry("2026-12-06", 100, "Unknown"), randomUUID()));
assert.throws(() => changeBodyRows(rows, { ...rows[0], cm: 301 }, randomUUID()));
assert.throws(() => changeBodyRows(rows, { ...rows[0], cm: 79 }, rows[0].version));
const old = rows[0];
const changed = changeBodyRows(rows, { ...old, cm: 79 }, randomUUID());
assert.equal(changed.length, rows.length);
assert.equal(changed[0].cm, 79);
assert.throws(() => changeBodyRows(changed, old, randomUUID(), true));
const removed = changeBodyRows(changed, changed[0], randomUUID(), true);
assert.equal(removed.length, rows.length - 1);
const restored = changeBodyRows(removed, { ...changed[0], version: "" }, randomUUID());
assert.equal(restored.length, rows.length);
assert.throws(() => changeBodyRows(restored, { ...changed[0], version: "" }, randomUUID()));
let full = [];
for (let i = 0; i < BODY_MAX_ROWS; i++) {
  const d = new Date("2026-01-01T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + i);
  full = changeBodyRows(full, newEntry(d.toISOString().slice(0, 10)), randomUUID());
}
assert.throws(() => changeBodyRows(full, newEntry("2026-12-31"), randomUUID()));
assert.equal(full.length, BODY_MAX_ROWS);
const data = new Map(),
  storage = {
    getItemAsync: async (k) => data.get(k) ?? null,
    setItemAsync: async (k, v) => data.set(k, v),
  };
const store = createBodyStore(storage);
const live = () => true;
assert.deepEqual(await store.read(owner, live), []);
const created = await store.change(owner, live, newEntry("2026-12-05"), randomUUID());
assert.deepEqual(await store.read(other, live), []);
assert.equal((await store.read(owner, live))[0].cm, 80);
const pair = await Promise.allSettled([
  store.change(owner, live, { ...created[0], cm: 81 }, randomUUID()),
  store.change(owner, live, { ...created[0], cm: 82 }, randomUUID()),
]);
assert.equal(pair.filter((x) => x.status === "fulfilled").length, 1);
assert.equal(pair.filter((x) => x.status === "rejected").length, 1);
assert.equal((await store.read(owner, live))[0].cm, 81);
await assert.rejects(store.read(owner, () => false));
await assert.rejects(store.change(owner, () => false, newEntry("2026-12-06"), randomUUID()));
const invalidKey = "tools.body." + other;
data.set(invalidKey, "invalid");
await assert.rejects(store.change(other, live, newEntry("2026-12-06"), randomUUID()));
assert.equal(data.get(invalidKey), "invalid");
let resolveRead,
  valid = true,
  writes = 0;
const delayed = createBodyStore({
  getItemAsync: () =>
    new Promise((resolve) => {
      resolveRead = resolve;
    }),
  setItemAsync: async () => {
    writes++;
  },
});
const inflight = delayed.change(owner, () => valid, newEntry("2026-12-06"), randomUUID());
await new Promise((r) => setImmediate(r));
valid = false;
resolveRead(null);
await assert.rejects(inflight);
assert.equal(writes, 0);
console.log(
  "Body measurements: bounded encrypted-store adapter, exact part/day/revision, chart geometry, old owner and corrupt/partial write refusal passed",
);
