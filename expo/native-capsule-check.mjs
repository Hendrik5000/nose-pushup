import assert from "node:assert/strict";
import { createCapsuleStore, capsuleDate, capsuleState } from "./native-capsule.js";
const data = new Map();
const storage = {
  async getItemAsync(key) {
    return data.get(key) ?? null;
  },
  async setItemAsync(key, value) {
    data.set(key, value);
  },
};
let date = "2027-01-31",
  valid = true;
const store = createCapsuleStore(storage, () => date);
const current = () => valid;
const id = "00000000-0000-4000-8000-000000000001";
const message = "Geheimer Brief\nZweite Zeile";
assert.equal(capsuleDate("month", date), "2027-02-28");
assert.equal(capsuleDate("year", "2028-02-29"), "2029-02-28");
assert.equal(capsuleDate("half", "2027-08-31"), "2028-02-29");
assert.equal(capsuleDate("month", "2027-02-30"), "");
const entry = { id, text: message, written: date, opens: "2027-02-01" };
await assert.rejects(store.seal("a", current, { ...entry, opens: "2027-01-31" }));
await assert.rejects(store.seal("a", current, { ...entry, opens: "2027-02-30" }));
await assert.rejects(store.seal("a", current, { ...entry, written: "2027-01-30" }));
const sealed = await store.seal("a", current, entry);
assert.deepEqual(sealed, [{ id, written: date, opens: "2027-02-01", opened: "" }]);
assert(!JSON.stringify(await store.read("a", current)).includes(message));
assert.equal(capsuleState(sealed[0], date).text, "Noch 1 Tag");
await assert.rejects(store.open("a", current, id), /verschlossen/);
await assert.rejects(store.open("b", current, id));
assert.deepEqual(await store.read("b", current), []);
await assert.rejects(store.seal("a", current, entry));
assert.deepEqual(await store.remove("a", current, id), []);
assert.deepEqual(await store.restore("a", current, id), sealed);
await assert.rejects(store.restore("a", current, id));
date = "2027-02-01";
assert.equal(capsuleState(sealed[0], date).id, "ready");
const result = await store.open("a", current, id);
assert.deepEqual(result.letter, { written: "2027-01-31", text: message });
assert.equal(result.rows[0].opened, date);
assert.equal((await store.open("a", current, id)).letter.text, message);
assert(!JSON.stringify(await store.read("a", current)).includes(message));
valid = false;
await assert.rejects(store.open("a", current, id), /gewechselt/);
await assert.rejects(store.remove("a", current, id), /gewechselt/);
valid = true;
const bounded = createCapsuleStore(storage, () => date);
for (let i = 1; i <= 3; i++) {
  await bounded.seal("limit", current, {
    id: "00000000-0000-4000-8000-" + String(i).padStart(12, "0"),
    text: "x".repeat(4000),
    written: date,
    opens: "2027-03-01",
  });
}
await assert.rejects(
  bounded.seal("limit", current, {
    id: "00000000-0000-4000-8000-000000000004",
    text: "x".repeat(4000),
    written: date,
    opens: "2027-03-01",
  }),
  /Speicher voll/,
);
assert.equal((await bounded.read("limit", current)).length, 3);
const badKey = "tools.capsule.bad";
data.set(badKey, "not json");
await assert.rejects(store.read("bad", current), /nicht lesbar/);
assert.equal(data.get(badKey), "not json");
let release;
const waiting = createCapsuleStore(
  {
    getItemAsync: () => new Promise((r) => (release = r)),
    setItemAsync: () => assert.fail("stale write"),
  },
  () => date,
);
const operation = waiting.seal("a", current, { ...entry, written: date, opens: "2027-03-01" });
await new Promise((r) => setImmediate(r));
valid = false;
release(null);
await assert.rejects(operation, /gewechselt/);
valid = true;
await store.remove("a", current, id);
store.clearUndo("a");
await assert.rejects(store.restore("a", current, id));
console.log(
  "Native capsule: date, leap year, no early read, owner, sealed metadata, remove/undo, persistence, invalid storage and lease verified",
);
