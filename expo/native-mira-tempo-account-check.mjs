import assert from "node:assert/strict";
import { createNativeTempoAccount } from "./native-mira-tempo-account.js";

const owner = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
let active = true,
  user = owner,
  anonymous = false,
  calls = [],
  writes = [],
  corrupt = false;
let row = null;
const client = {
  auth: { getUser: async () => ({ data: { user: { id: user, is_anonymous: anonymous } } }) },
  from(table) {
    assert.equal(table, "alo_account_preferences");
    const filters = [];
    const query = {
      select(cols) {
        assert.equal(cols, "user_id,key,value,revision");
        return query;
      },
      eq(key, value) {
        filters.push([key, value]);
        return query;
      },
      async maybeSingle() {
        calls.push(filters);
        assert.deepEqual(filters, [
          ["user_id", owner],
          ["key", "mira-tempo"],
        ]);
        return { data: row ? { ...row } : null };
      },
    };
    return query;
  },
  async rpc(name, args) {
    assert.equal(name, "alo_save_account_preference");
    assert.equal(args.p_expected_user, owner);
    assert.equal(args.p_key, "mira-tempo");
    assert(["calm", "normal", "brisk"].includes(args.p_value));
    assert.deepEqual(Object.keys(args).sort(), [
      "p_expected_revision",
      "p_expected_user",
      "p_key",
      "p_value",
    ]);
    writes.push(args);
    if ((row?.revision ?? 0) !== args.p_expected_revision) return { data: 0 };
    const next = args.p_expected_revision + 1;
    row = {
      user_id: owner,
      key: "mira-tempo",
      revision: next,
      value: corrupt ? "invalid" : args.p_value,
    };
    return { data: next };
  },
};
const make = () => createNativeTempoAccount(client, { owner, epoch: 1, current: () => active });
let api = make();
assert.equal((await api.save("calm", 0)).status, "invalid");
assert.equal(writes.length, 0);
assert.deepEqual(await api.read(), { status: "ready", row: null });
assert.equal((await api.save("custom-voice-id", 0)).status, "invalid");
assert.equal(writes.length, 0);
assert.deepEqual(await api.save("calm", 0), {
  status: "saved",
  row: { revision: 1, value: "calm" },
});
assert.equal((await api.save("calm", 1)).status, "unchanged");
assert.equal(writes.length, 1);
row = { ...row, value: "brisk", revision: 2 };
assert.equal((await api.save("normal", 1)).status, "conflict");
assert.equal((await api.save("normal", 2)).status, "invalid");
assert.equal((await api.read()).row.value, "brisk");
corrupt = true;
assert.equal((await api.save("normal", 2)).status, "unconfirmed");
corrupt = false;
assert.equal((await api.read()).status, "unavailable");
row = { ...row, value: "normal" };
api = make();
await api.read();
user = other;
assert.equal((await api.save("brisk", 3)).status, "stale");
user = owner;
anonymous = true;
assert.equal((await api.read()).status, "guest");
anonymous = false;
active = false;
assert.equal((await api.read()).status, "stale");
assert.equal(writes.length, 3);
console.log(
  "Mira account tempo: exact scalar, owner/CAS/readback, unchanged/conflict/unconfirmed/guest/stale passed",
);
