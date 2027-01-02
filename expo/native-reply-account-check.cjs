const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("@babel/core");
const cache = new Map();
function load(name) {
  if (cache.has(name)) return cache.get(name);
  const file = [".js", ".ts"].map((ext) => path.join(__dirname, name + ext)).find(fs.existsSync);
  assert(file, name);
  const out = {};
  const code = transformSync(fs.readFileSync(file, "utf8"), {
    plugins: [
      ["@babel/plugin-transform-typescript", { isTSX: true }],
      "@babel/plugin-transform-modules-commonjs",
    ],
  }).code;
  new Function("require", "exports", code)(load, out);
  cache.set(name, out);
  return out;
}
const { createNativeReplyAccount, sameMiraReply } = load("./native-reply-account");
const { isMiraReplyPreferences, miraReplyPreferenceExample } = load("./mira-reply-preferences");
const owner = "11111111-2222-4333-8444-555555555555";
const other = "21111111-2222-4333-8444-555555555555";
const initial = { length: "standard", language: "de" };
const next = { length: "detailed", language: "en", tone: "friendly" };
async function run() {
  let live = true,
    identity = { id: owner, is_anonymous: false },
    row = null,
    writes = 0,
    reads = 0,
    intercept = null;
  const client = {
    auth: { getUser: async () => ({ data: { user: identity }, error: null }) },
    from(table) {
      assert.equal(table, "alo_account_preferences");
      return {
        select(columns) {
          assert.equal(columns, "user_id,key,value,revision");
          return {
            eq(field, id) {
              assert.equal(field, "user_id");
              assert.equal(id, owner);
              return {
                eq(key, value) {
                  assert.equal(key, "key");
                  assert.equal(value, "mira-reply");
                  return {
                    maybeSingle: async () => {
                      reads++;
                      return { data: row, error: null };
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
      writes++;
      assert.equal(name, "alo_save_account_preference");
      assert.equal(args.p_expected_user, owner);
      assert.equal(args.p_key, "mira-reply");
      if (intercept) return intercept(args);
      if ((row?.revision ?? 0) !== args.p_expected_revision) return { data: 0, error: null };
      row = {
        user_id: owner,
        key: "mira-reply",
        value: args.p_value,
        revision: args.p_expected_revision + 1,
      };
      return { data: row.revision, error: null };
    },
  };
  const lease = { owner, current: () => live };
  const controller = createNativeReplyAccount(client, lease);
  assert.deepEqual(await controller.read(), { status: "ready", row: null });
  assert.equal((await controller.save({ ...next, system: "bad" }, 0)).status, "invalid");
  assert.equal(writes, 0);
  assert.equal((await controller.save(next, 0)).status, "saved");
  assert.equal(writes, 1);
  assert(sameMiraReply(row.value, next));
  assert.equal(row.revision, 1);
  assert.equal((await controller.save(next, 1)).status, "unchanged");
  assert.equal(writes, 1);
  row = { ...row, revision: 2, value: initial };
  assert.equal((await controller.save(next, 1)).status, "conflict");
  assert.equal(writes, 1); // unchanged preflight did not overwrite
  assert.equal((await controller.save(next, 1)).status, "invalid");
  assert.equal((await controller.read()).row.revision, 2);
  const pending = controller.save(next, 2);
  assert.equal((await controller.save(next, 2)).status, "busy");
  assert.equal((await pending).status, "saved");
  identity = { id: other, is_anonymous: false };
  assert.equal((await controller.read()).status, "stale");
  identity = { id: owner, is_anonymous: true };
  assert.equal((await controller.read()).status, "guest");
  identity = { id: owner, is_anonymous: false };
  row = { ...row, user_id: other };
  assert.equal((await controller.read()).status, "unavailable");
  row = { ...row, user_id: owner, value: { ...next, prompt: "bad" } };
  assert.equal((await controller.read()).status, "unavailable");
  row = { ...row, value: initial };
  await controller.read();
  intercept = () => {
    live = false;
    return { data: row.revision + 1, error: null };
  };
  assert.equal((await controller.save(next, row.revision)).status, "stale");
  const before = reads;
  assert.equal((await controller.read()).status, "stale");
  assert.equal(reads, before);
  assert(
    !isMiraReplyPreferences({
      length: "short",
      language: "en",
      custom: "anything",
    }),
  );
  assert(miraReplyPreferenceExample(next).answer.startsWith("Gladly!"));
  console.log(
    "Reply-style account: explicit CAS, conflict, duplicate, stale/guest, foreign or malformed row, fixed example passed",
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
