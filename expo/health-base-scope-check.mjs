import assert from "node:assert/strict";
import { BASE_HEALTH, permission, readBaseHealth, selectedBase } from "./health-base-scope.ts";
import { localDay, saveImport } from "./health-data.ts";

const day = localDay();
const approved = Object.fromEntries(BASE_HEALTH.map((m) => [permission(m.id), "granted"]));
let alive = true,
  requests = [],
  reads = [];
function read(ids, raw, grants = approved) {
  return readBaseHealth({
    ids,
    day,
    current: () => alive,
    permissions: async (names) => {
      requests.push(names);
      return grants;
    },
    read: async (ids) => {
      reads.push(ids);
      return raw;
    },
  });
}
assert.equal(selectedBase(["STEPS", "STEPS"]), null);
assert.equal(selectedBase(["HEART_RATE"]), null);
assert.equal((await read([], {})).status, "stale");
assert.deepEqual(requests, []);
assert.deepEqual(await read(["STEPS"], { day, steps: 1234 }), {
  status: "ready",
  preview: { day, steps: 1234 },
  partial: false,
});
assert.deepEqual(requests.pop(), [permission("STEPS")]);
assert.deepEqual(reads.pop(), ["STEPS"]);
assert.deepEqual(
  await read(["STEPS", "SLEEP"], { day, steps: 0 }, { [permission("STEPS")]: "granted" }),
  {
    status: "ready",
    preview: { day, steps: 0 },
    partial: true,
  },
);
assert.deepEqual(reads.pop(), ["STEPS"]);
assert.equal((await read(["STEPS"], { day, steps: 1, sleep_min: 5 })).status, "failed");
assert.equal((await read(["STEPS"], { day, steps: 200001 })).status, "failed");
assert.equal((await read(["STEPS"], { day, steps: 1.5 })).status, "failed");
assert.equal((await read(["STEPS"], { day, steps: "1" })).status, "failed");
assert.equal((await read(["SLEEP"], { day: "2000-01-01", sleep_min: 4 })).status, "changedDay");
assert.deepEqual(await read(["SLEEP"], { day, partial: true }), {
  status: "ready",
  preview: null,
  partial: true,
});
const count = reads.length;
assert.equal((await read(["SLEEP"], {}, {})).status, "denied");
assert.equal(reads.length, count);
assert.equal(
  (
    await readBaseHealth({
      ids: ["STEPS"],
      day,
      current: () => alive,
      permissions: async () => {
        alive = false;
        return approved;
      },
      read: async () => {
        throw Error("must not read");
      },
    })
  ).status,
  "stale",
);
alive = true;
assert.equal(
  (
    await readBaseHealth({
      ids: ["STEPS"],
      day,
      current: () => alive,
      permissions: async () => approved,
      read: async () => {
        alive = false;
        return { day, steps: 1 };
      },
    })
  ).status,
  "stale",
);

let writes = [];
function fakeDb(auth, finish = () => {}) {
  return {
    auth: { getSession: auth },
    from: (table) => {
      assert.equal(table, "health_entries");
      return {
        upsert(row, options) {
          writes.push(row);
          assert.deepEqual(options, { onConflict: "user_id,day", defaultToNull: false });
          return {
            select: () => ({
              single: async () => {
                finish();
                return { data: { day } };
              },
            }),
          };
        },
      };
    },
  };
}
const session = async () => ({ data: { session: { user: { id: "owner" } } } });
alive = true;
await saveImport(
  fakeDb(session),
  "owner",
  { day, steps: 10, sleep_min: 42 },
  ["steps"],
  () => alive,
);
assert.deepEqual(writes, [{ user_id: "owner", day, source: "health_connect", steps: 10 }]);
await assert.rejects(
  saveImport(
    fakeDb(async () => {
      alive = false;
      return session();
    }),
    "owner",
    { day, steps: 1 },
    ["steps"],
    () => alive,
  ),
);
assert.equal(writes.length, 1, "revocation while reading session prevents the upsert");
await assert.rejects(
  saveImport(fakeDb(session), "owner", { day, steps: 1 }, ["steps"], () => false),
);
assert.equal(writes.length, 1);
alive = true;
await assert.rejects(
  saveImport(
    fakeDb(session, () => {
      alive = false;
    }),
    "owner",
    { day, steps: 1 },
    ["steps"],
    () => alive,
  ),
);
assert.equal(
  writes.length,
  2,
  "already-issued write cannot be undone but must not show a stale success",
);
console.log(
  "Health Connect: metric-scoped permission/read, strict preview, stale owner/day and sparse explicit save tests passed",
);

const { healthPreviewPermissionState } = await import("./health-preview-permissions.ts");
const checks = [];
const check = async (permission) => {
  checks.push(permission);
  return true;
};
assert.equal(await healthPreviewPermissionState(["STEPS", "SLEEP"], () => true, check), "granted");
assert.deepEqual(checks.splice(0), [permission("STEPS"), permission("SLEEP")]);
assert.equal(await healthPreviewPermissionState(["WRITE_STEPS"], () => true, check), "denied");
assert.equal(await healthPreviewPermissionState(["STEPS", "STEPS"], () => true, check), "denied");
assert.deepEqual(checks, []);
assert.equal(
  await healthPreviewPermissionState(
    ["STEPS"],
    () => true,
    async () => false,
  ),
  "denied",
);
assert.equal(
  await healthPreviewPermissionState(
    ["STEPS"],
    () => true,
    async () => {
      throw Error("OS unavailable");
    },
  ),
  "denied",
);
let currentPreview = true;
assert.equal(
  await healthPreviewPermissionState(
    ["STEPS", "SLEEP"],
    () => currentPreview,
    async (name) => {
      checks.push(name);
      currentPreview = false;
      return true;
    },
  ),
  "stale",
);
assert.deepEqual(checks.splice(0), [permission("STEPS")]);
console.log(
  "Health Connect: existing OS grant rechecks only, revoked and stale results fail closed",
);
