import assert from "node:assert/strict";
import { test } from "node:test";
import { createSpotlightAccountScope } from "../expo/spotlight-scope.ts";
import {
  createProfileLookAccount,
  DEFAULT_PROFILE_LOOK,
  validProfileLook,
  bannerCrop,
} from "../expo/profile-look-account.js";
const picture = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==";
const initial = { banner: "own", frame: true, place: 17, picture };
function harness() {
  const scope = createSpotlightAccountScope();
  scope.update("a");
  let owner = "a",
    row = { user_id: "a", key: "profile-look", revision: 3, value: initial },
    guest = false,
    writes = 0,
    authHook = null,
    readHook = null,
    writeHook = null,
    selectionError = false;
  const switchTo = (next) => {
    owner = next;
    scope.update(next);
  };
  const db = {
    auth: {
      async getUser() {
        authHook?.();
        return { data: { user: { id: owner, is_anonymous: guest } } };
      },
    },
    from(table) {
      assert.equal(table, "alo_account_preferences");
      const predicates = [];
      return {
        select(columns) {
          assert.equal(columns, "user_id,key,value,revision");
          return this;
        },
        eq(key, value) {
          predicates.push([key, value]);
          return this;
        },
        async maybeSingle() {
          assert.deepEqual(predicates, [
            ["user_id", "a"],
            ["key", "profile-look"],
          ]);
          readHook?.();
          if (selectionError) return { error: true };
          return { data: row };
        },
      };
    },
    async rpc(name, payload) {
      assert.equal(name, "alo_save_account_preference");
      assert.equal(payload.p_key, "profile-look");
      assert.equal(payload.p_expected_user, "a");
      writes++;
      writeHook?.();
      if (owner !== payload.p_expected_user || guest) return { error: true };
      if (payload.p_expected_revision !== (row?.revision ?? 0)) return { data: 0 };
      row = {
        user_id: "a",
        key: "profile-look",
        revision: payload.p_expected_revision + 1,
        value: payload.p_value,
      };
      return { data: row.revision };
    },
  };
  return {
    sync: createProfileLookAccount(db, scope.capture("a")),
    switchTo,
    get writes() {
      return writes;
    },
    get row() {
      return row;
    },
    set row(next) {
      row = next;
    },
    set guest(next) {
      guest = next;
    },
    set authHook(next) {
      authHook = next;
    },
    set readHook(next) {
      readHook = next;
    },
    set writeHook(next) {
      writeHook = next;
    },
    set selectionError(next) {
      selectionError = next;
    },
  };
}
test("reads authentic owner and preserves all cloud fields on explicit palette, frame and crop changes", async () => {
  const h = harness();
  assert.deepEqual(await h.sync.read(), { status: "ready", row: { revision: 3, value: initial } });
  assert.equal(h.writes, 0);
  assert.deepEqual(await h.sync.save({ banner: 4 }), {
    status: "saved",
    value: { ...initial, banner: 4 },
  });
  assert.equal(h.row.value.picture, picture);
  assert.equal(h.row.value.place, 17);
  assert.deepEqual(await h.sync.save({ frame: false }), {
    status: "saved",
    value: { ...initial, banner: 4, frame: false },
  });
  assert.equal((await h.sync.save({ banner: "own" })).status, "saved");
  assert.equal((await h.sync.save({ place: 90 })).status, "saved");
  assert.equal(h.row.revision, 7);
  assert.equal(h.row.value.picture, picture);
});
test("no auto-adoption: absent cloud row stays absent until explicit choice, and arbitrary private image is rejected", async () => {
  const h = harness();
  h.row = null;
  assert.deepEqual(await h.sync.read(), { status: "ready", row: null });
  assert.equal(h.writes, 0);
  assert.equal((await h.sync.save({ picture })).status, "invalid");
  assert.equal((await h.sync.save({ banner: "own" })).status, "invalid");
  assert.equal(h.writes, 0);
  assert.equal((await h.sync.save({ banner: 2 })).status, "saved");
  assert.deepEqual(h.row.value, { ...DEFAULT_PROFILE_LOOK, banner: 2 });
});
test("cloud CAS conflict preserves newer fields and requires explicit reload", async () => {
  const h = harness();
  await h.sync.read();
  h.row = { ...h.row, revision: 4, value: { ...initial, frame: false } };
  assert.equal((await h.sync.save({ banner: 1 })).status, "conflict");
  assert.equal(h.row.value.frame, false);
  assert.equal(h.writes, 1);
  assert.equal((await h.sync.save({ banner: 2 })).status, "unavailable");
  assert.equal(h.writes, 1);
  await h.sync.read();
  assert.equal((await h.sync.save({ banner: 2 })).status, "saved");
  assert.equal(h.row.value.frame, false);
});
test("A→B→A during read invalidates private picture and prevents writes", async () => {
  const h = harness();
  h.readHook = () => {
    h.switchTo("b");
    h.switchTo("a");
  };
  assert.deepEqual(await h.sync.read(), { status: "stale" });
  assert.equal((await h.sync.save({ banner: 1 })).status, "stale");
  assert.equal(h.writes, 0);
});
test("A→B→A during authentication before write never dispatches, while wrong owner at RPC cannot mutate", async () => {
  const h = harness();
  await h.sync.read();
  h.authHook = () => {
    h.switchTo("b");
    h.switchTo("a");
  };
  assert.equal((await h.sync.save({ banner: 1 })).status, "stale");
  assert.equal(h.writes, 0);
  const k = harness();
  await k.sync.read();
  k.writeHook = () => k.switchTo("b");
  assert.equal((await k.sync.save({ banner: 1 })).status, "stale");
  assert.equal(k.row.revision, 3);
});
test("guest, corrupt remote data, read or local-scope failure fail closed with no writes", async () => {
  const h = harness();
  h.guest = true;
  assert.equal((await h.sync.read()).status, "guest");
  assert.equal((await h.sync.save({ banner: 1 })).status, "unavailable");
  h.guest = false;
  h.selectionError = true;
  assert.equal((await h.sync.read()).status, "unavailable");
  h.selectionError = false;
  h.row = { ...h.row, user_id: "b" };
  assert.equal((await h.sync.read()).status, "unavailable");
  h.row = { ...h.row, user_id: "a", value: { ...initial, picture: "https://example.test/image" } };
  assert.equal((await h.sync.read()).status, "unavailable");
  assert.equal(h.writes, 0);
});
test("exact layout validation and Web crop math", () => {
  assert.equal(validProfileLook(initial), true);
  for (const bad of [
    null,
    { ...initial, extra: 1 },
    { ...initial, banner: 6 },
    { ...initial, picture: "data:image/png;base64,abc" },
    { ...initial, place: Infinity },
    { ...initial, picture: "data:image/jpeg;base64," + "a".repeat(600000) },
  ])
    assert.equal(validProfileLook(bad), false);
  assert.deepEqual(bannerCrop(200, 100, 100, 100, 25), {
    width: 200,
    height: 200,
    left: 0,
    top: -25,
  });
  assert.deepEqual(bannerCrop(200, 100, 400, 100, 25), {
    width: 400,
    height: 100,
    left: -100,
    top: 0,
  });
  assert.equal(bannerCrop(0, 100, 1, 1, 25), null);
});

test("explicit default palette with absent cloud row really creates the preference", async () => {
  const h = harness();
  h.row = null;
  await h.sync.read();
  assert.equal((await h.sync.save({ banner: 0 })).status, "saved");
  assert.equal(h.writes, 1);
  assert.equal(h.row.revision, 1);
  assert.deepEqual(h.row.value, DEFAULT_PROFILE_LOOK);
});

test("explicit same-value choice cannot falsely report saved after another device changed it", async () => {
  const h = harness();
  await h.sync.read();
  h.row = { ...h.row, revision: 4, value: { ...initial, banner: 5 } };
  assert.equal((await h.sync.save({ banner: "own" })).status, "conflict");
  assert.equal(h.row.value.banner, 5);
});
