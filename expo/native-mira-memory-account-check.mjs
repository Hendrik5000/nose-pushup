import assert from "node:assert/strict";
import { createNativeMiraMemoryAccount, MEMORY_MAX } from "./native-mira-memory-account.js";
const owner = "11111111-2222-4333-8444-555555555555",
  other = "21111111-2222-4333-8444-555555555555";
let live = true,
  identity = { id: owner, is_anonymous: false },
  rows = [],
  calls = [],
  reads = 0,
  mode = "normal",
  seq = 0;
const createdAt = "2027-01-02T00:00:00.000Z";
const client = {
  auth: { getUser: async () => ({ data: { user: identity }, error: null }) },
  from(table) {
    assert.equal(table, "mira_memory_notes");
    return {
      select(columns) {
        assert.equal(columns, "user_id,id,text,source,created_at");
        return {
          eq(key, value) {
            assert.equal(key, "user_id");
            assert.equal(value, owner);
            return {
              order(key, order) {
                assert.equal(key, "created_at");
                assert.equal(order.ascending, false);
                return {
                  limit: async (limit) => {
                    assert.equal(limit, MEMORY_MAX + 1);
                    reads++;
                    return { data: structuredClone(rows), error: null };
                  },
                };
              },
            };
          },
        };
      },
    };
  },
  rpc: async (name, args) => {
    calls.push({ name, args });
    assert.equal(args.p_expected_user, owner);
    if (mode === "stale") {
      live = false;
      return { data: true, error: null };
    }
    if (mode === "unconfirmed") return { data: true, error: null };
    if (name === "mira_memory_save_for_owner") {
      const prior = rows.find((x) => x.id === args.p_id);
      if (prior) {
        if (prior.text !== args.p_expected_text) return { data: false, error: null };
        prior.text = args.p_text;
        prior.source = args.p_source;
      } else
        rows.unshift({
          user_id: owner,
          id: args.p_id,
          text: args.p_text,
          source: args.p_source,
          created_at: args.p_created_at,
        });
    } else {
      assert.equal(name, "mira_memory_delete_for_owner");
      assert.equal(args.p_clear_id, null);
      assert.equal(args.p_ids.length, 1);
      rows = rows.filter((x) => !args.p_ids.includes(x.id));
    }
    return { data: true, error: null };
  },
};
const controller = createNativeMiraMemoryAccount(
  client,
  { owner, epoch: 1, current: () => live },
  () => "test-" + ++seq,
  () => new Date(createdAt),
);
assert.equal((await controller.save("before read")).status, "invalid");
assert.equal(calls.length, 0);
assert.deepEqual(await controller.read(), { status: "ready", notes: [] });
const add = await controller.save("  kurze Antworten   bevorzugt  ");
assert.equal(add.status, "saved");
assert.equal(add.notes[0].text, "kurze Antworten bevorzugt");
assert.equal(calls.length, 1);
assert.equal(calls[0].args.p_expected_text, null);
assert.equal((await controller.save("KURZE ANTWORTEN BEVORZUGT")).status, "duplicate");
assert.equal(calls.length, 1);
assert.equal((await controller.save("x".repeat(281))).status, "invalid");
let old = add.notes[0];
rows[0].text = "Remote Änderung";
assert.equal((await controller.save("Meine Änderung", old)).status, "conflict");
assert.equal(calls.length, 1);
old = (await controller.read()).notes[0];
const edit = await controller.save("Neue Notiz", old);
assert.equal(edit.status, "saved");
assert.equal(calls[1].args.p_expected_text, "Remote Änderung");
assert.equal((await controller.remove(old)).status, "conflict");
assert.equal(calls.length, 2);
assert.equal((await controller.remove(edit.notes[0])).status, "deleted");
assert.deepEqual(rows, []);
assert.equal(calls.length, 3);
identity = { id: other, is_anonymous: false };
assert.equal((await controller.read()).status, "stale");
identity = { id: owner, is_anonymous: true };
assert.equal((await controller.read()).status, "guest");
identity = { id: owner, is_anonymous: false };
rows = [{ user_id: other, id: "remote", text: "other", source: "manual", created_at: createdAt }];
assert.equal((await controller.read()).status, "unavailable");
rows = [];
await controller.read();
mode = "unconfirmed";
assert.equal((await controller.save("nicht bestätigt")).status, "unconfirmed");
assert.equal((await controller.save("nicht automatisch wiederholen")).status, "invalid");
mode = "normal";
rows = Array.from({ length: MEMORY_MAX }, (_, i) => ({
  user_id: owner,
  id: "limit-" + i,
  text: "Notiz " + i,
  created_at: createdAt,
  source: "manual",
}));
assert.equal((await controller.read()).notes.length, MEMORY_MAX);
assert.equal((await controller.save("41ste")).status, "full");
rows.push({ ...rows[0], id: "extra" });
assert.equal((await controller.read()).status, "unavailable");
rows = [];
await controller.read();
const pending = controller.save("eins");
assert.equal((await controller.save("zwei")).status, "busy");
assert.equal((await pending).status, "saved");
await controller.read();
mode = "stale";
assert.equal((await controller.save("stale")).status, "stale");
const before = reads;
assert.equal((await controller.read()).status, "stale");
assert.equal(reads, before);
console.log(
  "Native memory: owner scope, explicit read/write, duplicate/bounds, CAS edit, single deletion, readback, concurrent/stale and malformed rows passed",
);
