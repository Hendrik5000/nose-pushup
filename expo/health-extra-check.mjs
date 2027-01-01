import assert from "node:assert/strict";
import { readExtraHealth, normalizeExtra, selectedExtra } from "./health-extra.ts";
const day = "2027-01-02";
const prefix = "android.permission.health.READ_";
const data = {
  day,
  heart_bpm: 72,
  distance_m: 2500,
  exercise_min: 35,
  weight_g: 70120,
  steps: 3000,
};
const ids = ["HEART_RATE", "DISTANCE", "EXERCISE", "WEIGHT"];
assert.deepEqual(
  normalizeExtra(data, ids, day).map((r) => [r.id, r.value, r.unit]),
  [
    ["HEART_RATE", 72, "bpm"],
    ["DISTANCE", 2.5, "km"],
    ["EXERCISE", 35, "min"],
    ["WEIGHT", 70.12, "kg"],
  ],
);
assert.deepEqual(
  normalizeExtra(data, ["DISTANCE"], day).map((r) => r.id),
  ["DISTANCE"],
);
assert.deepEqual(
  normalizeExtra(
    { ...data, heart_bpm: 0, distance_m: -1, exercise_min: 0, weight_g: NaN },
    ids,
    day,
  ).map((r) => [r.id, r.value]),
  [["EXERCISE", 0]],
);
assert.equal(normalizeExtra(data, ids, "2027-01-03"), null);
for (const invalid of [null, [], ["STEPS"], ["HEART_RATE", "HEART_RATE"], ["unknown"]])
  assert.equal(selectedExtra(invalid), null);
let requests = [],
  reads = [],
  active = true;
const args = {
  ids: ["HEART_RATE", "DISTANCE"],
  day,
  current: () => active,
  permissions: async (names) => {
    requests.push(names);
    return { [prefix + "HEART_RATE"]: "granted", [prefix + "DISTANCE"]: "denied" };
  },
  read: async (names) => {
    reads.push(names);
    return data;
  },
};
let res = await readExtraHealth(args);
assert.deepEqual(requests, [[prefix + "HEART_RATE", prefix + "DISTANCE"]]);
assert.deepEqual(reads, [["HEART_RATE"]]);
assert.equal(res.status, "ready");
assert.equal(res.partial, true);
assert.deepEqual(
  res.rows.map((r) => r.id),
  ["HEART_RATE"],
);
res = await readExtraHealth({ ...args, permissions: async () => ({}) });
assert.equal(res.status, "denied");
assert.equal(reads.length, 1);
res = await readExtraHealth({
  ...args,
  permissions: async () => {
    active = false;
    return { [prefix + "HEART_RATE"]: "granted" };
  },
});
assert.equal(res.status, "stale");
assert.equal(reads.length, 1);
active = true;
res = await readExtraHealth({
  ...args,
  read: async () => {
    active = false;
    return data;
  },
});
assert.equal(res.status, "stale");
assert.deepEqual(res.rows, []);
active = true;
res = await readExtraHealth({ ...args, read: async () => ({ ...data, day: "2027-01-03" }) });
assert.equal(res.status, "changedDay");
res = await readExtraHealth({
  ...args,
  read: async () => {
    throw Error("private error");
  },
});
assert.equal(res.status, "failed");
assert.deepEqual(res.rows, []);
console.log(
  "Health Connect extra explicit scope, partial permission, normalized units, no stale health receipts passed",
);
