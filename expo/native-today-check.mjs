import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { TODAY_COLUMNS, normalizeToday, readNativeToday, groupToday } from "./native-today.js";
const owner = "00000000-0000-4000-8000-000000000001",
  other = "00000000-0000-4000-8000-000000000002";
const row = (id, patch = {}) => ({
  user_id: owner,
  id,
  kind: "task",
  deleted: false,
  title: "Synthetische Aufgabe " + id,
  done: false,
  due: null,
  priority: null,
  wait: null,
  ...patch,
});
const today = "2027-01-02";
const values = [
  row("overdue", { due: "2027-01-01", priority: "high" }),
  row("today", { due: today }),
  row("week", { due: "2027-01-09" }),
  row("later", { due: "2027-01-10" }),
  row("none"),
  row("waiting", { due: today, wait: "manual" }),
  row("wait-until", { wait: "2027-01-03" }),
  row("done", { done: true }),
];
const normalized = normalizeToday(values, owner);
assert.deepEqual(
  groupToday(normalized.rows, today).map((g) => g.rows.map((r) => r.id)),
  [["overdue", "today"], ["week"], ["later", "none"], ["waiting", "wait-until"], ["done"]],
);
assert.equal(normalizeToday([row("bad", { done: "false" })], owner).invalid, true);
assert.equal(normalizeToday([row("bad", { due: "2027-02-31" })], owner).rows[0].unknownDue, true);
assert.throws(() => normalizeToday([row("foreign", { user_id: other })], owner));
assert.throws(() => normalizeToday([row("x", { deleted: true })], owner));
assert.throws(() => normalizeToday([row("x"), row("x")], owner));
assert.equal(
  normalizeToday(
    Array.from({ length: 101 }, (_, i) => row(String(i))),
    owner,
  ).limited,
  true,
);
assert.equal(
  normalizeToday(
    Array.from({ length: 101 }, (_, i) => row(String(i))),
    owner,
  ).rows.length,
  100,
);
let requests = [],
  active = true,
  response = values,
  user = { id: owner, is_anonymous: false },
  onFetch = null;
const db = createClient("https://example.test", "synthetic-test-key", {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  global: {
    fetch: async (input, init) => {
      requests.push({
        url: new URL(typeof input === "string" ? input : (input.url ?? String(input))),
        method: init?.method ?? input.method ?? "GET",
      });
      if (onFetch) onFetch();
      return new Response(JSON.stringify(response), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  },
});
db.auth.getSession = async () => ({ data: { session: { user } }, error: null });
assert.deepEqual((await readNativeToday(db, owner, () => active)).rows, normalized.rows);
assert.equal(requests.length, 1);
assert.equal(requests[0].method, "GET");
assert.equal(requests[0].url.origin, "https://example.test");
assert.equal(requests[0].url.pathname, "/rest/v1/alo_records");
const q = requests[0].url.searchParams;
assert.equal(q.get("select"), TODAY_COLUMNS);
assert.equal(q.get("user_id"), "eq." + owner);
assert.equal(q.get("kind"), "eq.task");
assert.equal(q.get("deleted"), "eq.false");
assert.equal(q.get("order"), "updated_at.desc,id.asc");
assert.equal(q.get("limit"), "101");
user = { id: owner, is_anonymous: true };
await assert.rejects(readNativeToday(db, owner, () => active));
assert.equal(requests.length, 1);
user = { id: other, is_anonymous: false };
await assert.rejects(readNativeToday(db, owner, () => active));
assert.equal(requests.length, 1);
user = { id: owner, is_anonymous: false };
active = false;
await assert.rejects(readNativeToday(db, owner, () => active));
assert.equal(requests.length, 1);
active = true;
onFetch = () => {
  active = false;
};
await assert.rejects(readNativeToday(db, owner, () => active));
assert.equal(requests.length, 2);
active = true;
onFetch = () => {
  user = { id: other, is_anonymous: false };
};
await assert.rejects(readNativeToday(db, owner, () => active));
assert.equal(requests.length, 3);
active = true;
onFetch = null;
user = { id: owner, is_anonymous: false };
response = [row("foreign", { user_id: other })];
await assert.rejects(readNativeToday(db, owner, () => active));
assert.equal(requests.length, 4);
console.log(
  "Today: real pinned Supabase JS GET serialization via mocked fetch, owner/guest/revocation, projection, bounds and task groups passed",
);
