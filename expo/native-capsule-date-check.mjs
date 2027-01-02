import assert from "node:assert/strict";
import { chooseCapsuleDate, nextCapsuleDay } from "./native-capsule-date.js";
assert.equal(nextCapsuleDay("2028-02-28"), "2028-02-29");
assert.equal(nextCapsuleDay("2027-12-31"), "2028-01-01");
assert.equal(nextCapsuleDay("2099-12-31"), null);
assert.equal(nextCapsuleDay("2027-02-31"), null);
let current = true,
  day = "2027-01-31",
  seen = [];
const run = (bridge, selected = "", extra = {}) =>
  chooseCapsuleDate({
    bridge,
    selected,
    current: () => current,
    now: () => day,
    ...extra,
  });
assert.deepEqual(
  await run({
    chooseDate: async (...args) => {
      seen.push(args);
      return "2027-02-03";
    },
  }),
  { status: "ready", value: "2027-02-03" },
);
assert.deepEqual(seen, [["2027-02-01", "2027-02-01"]]);
await run(
  {
    chooseDate: async (...args) => {
      seen.push(args);
      return null;
    },
  },
  "2027-02-11",
);
assert.deepEqual(seen[1], ["2027-02-01", "2027-02-11"]);
assert.deepEqual(await run(null), { status: "unsupported" });
assert.deepEqual(await run({ chooseDate: async () => null }), { status: "cancelled" });
for (const invalid of ["2027-01-31", "2027-02-30", "2027-2-1", {}, undefined, "2100-01-01"])
  assert.deepEqual(await run({ chooseDate: async () => invalid }), { status: "invalid" });
assert.deepEqual(
  await run({
    chooseDate: async () => {
      throw Error("native");
    },
  }),
  { status: "failed" },
);
let resolve,
  invoked = false;
const pending = run({
  chooseDate: () => {
    invoked = true;
    return new Promise((r) => {
      resolve = r;
    });
  },
});
assert(invoked);
current = false;
resolve("2027-02-02");
assert.deepEqual(await pending, { status: "stale" });
assert.deepEqual(
  await run({
    chooseDate: () => {
      throw Error("not called");
    },
  }),
  { status: "stale" },
);
current = true;
assert.deepEqual(
  await run({
    chooseDate: async () => {
      day = "2027-02-01";
      return "2027-02-04";
    },
  }),
  { status: "invalid" },
);
day = "2099-12-31";
assert.deepEqual(
  await run({
    chooseDate: () => {
      throw Error("not called");
    },
  }),
  { status: "invalid" },
);
console.log(
  "Native capsule date: calendar bounds, exact date, cancel, expiry, stale owner and rejected native response passed",
);
