import assert from "node:assert/strict";
import { REVIEW_UID, FRIEND_UID, ROOM_ID, createReviewDb } from "./emulator-review-db.js";
import { createProfileLookAccount } from "./profile-look-account.js";
import { readNativeLifeFacts } from "./native-life.js";
import { inboxWithPreviews } from "./nexus-data.js";

const db = createReviewDb("2027-01-01");
const {
  data: { session },
} = await db.auth.getSession();
assert.equal(session.user.id, REVIEW_UID);
assert.equal(session.user.email, "browser-test@example.test");
assert.equal(session.access_token, "");
assert.deepEqual((await db.auth.getUser()).data, {
  user: { id: REVIEW_UID, is_anonymous: false },
});
const expectedLook = { banner: 2, frame: true, place: 17, picture: "" };
const lookAccount = createProfileLookAccount(db, {
  owner: REVIEW_UID,
  current: () => true,
});
assert.deepEqual(await lookAccount.read(), {
  status: "ready",
  row: { revision: 1, value: expectedLook },
});
assert.equal(
  (await db.from("alo_account_preferences").eq("user_id", FRIEND_UID).maybeSingle()).data,
  null,
);
// All fixture writes remain blocked, even via the product's genuine controller.
assert.equal((await lookAccount.save({ banner: 4 })).status, "unconfirmed");
assert.deepEqual(await lookAccount.read(), {
  status: "ready",
  row: { revision: 1, value: expectedLook },
});
for (const write of ["insert", "update", "upsert", "delete"]) {
  assert(
    (
      await db
        .from("alo_account_preferences")
        [write]({ value: {} })
        .eq("user_id", REVIEW_UID)
        .single()
    ).error,
  );
}
assert((await db.rpc("alo_save_account_preference")).error);
const profiles = await db.from("profiles").select("*").eq("id", REVIEW_UID).single();
assert.equal(profiles.data.display_name, "Alo Test");
assert.equal((await db.from("profiles").eq("id", FRIEND_UID).maybeSingle()).data, null);
assert.equal(
  (
    await db
      .from("messages")
      .eq("room_id", ROOM_ID)
      .is("conversation_id", null)
      .order("created_at", { ascending: false })
      .limit(1)
  ).data[0].user_id,
  REVIEW_UID,
);
// Count is not invented: one other-owner message, then one own message in the synthetic room.
const unread = () =>
  db
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("room_id", ROOM_ID)
    .is("conversation_id", null)
    .neq("user_id", REVIEW_UID);
assert.deepEqual(await unread(), { data: null, error: null, count: 1 });
assert.deepEqual(await unread().gt("created_at", "2027-01-01T10:00:00Z"), {
  data: null,
  error: null,
  count: 0,
});
assert((await db.from("messages").select("id", { count: "exact", head: true })).error);
assert(
  (
    await db
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("room_id", FRIEND_UID)
      .is("conversation_id", null)
      .neq("user_id", REVIEW_UID)
  ).error,
);
assert(
  (
    await db
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("room_id", ROOM_ID)
      .is("conversation_id", null)
      .neq("user_id", FRIEND_UID)
  ).error,
);
// Only the explicitly owner-scoped Character aggregate is simulated. Neither
// an unscoped nor another user's head count is accepted.
const workouts = () => db.from("workouts").select("id", { count: "exact", head: true });
assert.deepEqual(await workouts().eq("user_id", REVIEW_UID), {
  data: null,
  error: null,
  count: 2,
});
assert((await workouts()).error);
assert((await workouts().eq("user_id", FRIEND_UID)).error);
assert((await workouts().eq("room_id", ROOM_ID)).error);
assert((await workouts().eq("user_id", REVIEW_UID).neq("user_id", REVIEW_UID)).error);
const life = await readNativeLifeFacts(db, REVIEW_UID, () => true);
assert.equal(life.status, "ready");
assert.deepEqual(
  [life.facts.workouts, life.facts.battles, life.facts.friends, life.facts.longestStreak],
  [2, 3, 0, 7],
);
assert.equal(life.facts.bosses, null);
assert.equal((await readNativeLifeFacts(db, FRIEND_UID, () => true)).status, "stale");
// The exact isolated sleep dataset is a separate read fixture, never a
// fabricated result: the actual UI still runs the product calculation.
const sleepWorkout = () => db.from("workouts").select("id,user_id,created_at,exercise_id,count");
const sleepHealth = () => db.from("health_entries").select("user_id,day,sleep_min");
const sleepRange = (q) =>
  q
    .eq("user_id", REVIEW_UID)
    .gte("created_at", "2026-10-03T00:00:00.000Z")
    .lte("created_at", "2027-01-01T23:59:59.000Z")
    .order("created_at")
    .order("id")
    .range(0, 499);
const sleepResult = await sleepRange(sleepWorkout());
assert.equal(sleepResult.data.length, 7);
assert.equal(sleepResult.data.filter((row) => row.exercise_id === "plank").length, 1);
const health = await sleepHealth()
  .eq("user_id", REVIEW_UID)
  .gte("day", "2026-10-03")
  .lte("day", "2027-01-01")
  .order("day")
  .limit(92);
assert.equal(health.data.length, 6);
assert.deepEqual(
  health.data.map((row) => row.sleep_min),
  [480, 480, 480, 360, 360, 360],
);
assert((await sleepWorkout()).error);
assert((await sleepRange(sleepWorkout().eq("user_id", FRIEND_UID))).error);
assert((await sleepRange(sleepWorkout().update({ count: 0 }))).error);
assert(
  (await sleepHealth().eq("user_id", REVIEW_UID).gte("day", "2026-10-03").order("day").limit(92))
    .error,
);
assert(
  (
    await sleepWorkout()
      .eq("user_id", REVIEW_UID)
      .gte("created_at", "2026-01-01T00:00:00.000Z")
      .lte("created_at", "2027-01-01T23:59:59.000Z")
      .order("created_at")
      .order("id")
      .range(0, 499)
  ).error,
);
assert.deepEqual(await workouts().eq("user_id", REVIEW_UID), {
  data: null,
  error: null,
  count: 2,
});
const peerOwner = { owner: REVIEW_UID, current: () => true };
const inbox = await inboxWithPreviews(db, REVIEW_UID, {}, peerOwner);
const room = inbox.data.find((peer) => peer.room_id === ROOM_ID);
assert.equal(room.unread, 1);
assert.equal(room.preview, "Du: Das sind ausschließlich synthetische Nachrichten.");
const read = await inboxWithPreviews(
  db,
  REVIEW_UID,
  { ["room_id." + ROOM_ID]: "2027-01-01T10:00:00Z" },
  peerOwner,
);
assert.equal(read.data.find((peer) => peer.room_id === ROOM_ID).unread, 0);
const first = await db.from("health_entries").eq("day", "2027-01-01").single();
first.data.steps = 99999;
assert.equal((await db.from("health_entries").single()).data.steps, 6200, "Read data is a copy");
for (const write of ["insert", "update", "upsert", "delete"]) {
  const result = await db
    .from("profiles")
    [write]({ xp: 999999 })
    .eq("id", REVIEW_UID)
    .select("*")
    .single();
  assert(result.error, write + " is blocked");
}
assert.equal((await db.from("profiles").single()).data.xp, 450);
for (const rpc of ["create_group", "get_or_create_dm", "send_friend_request_by_code", "claim_xp"])
  assert((await db.rpc(rpc)).error);
assert.equal((await db.rpc("has_global_role")).data, false);
assert((await db.auth.signInWithOAuth({})).error);
assert((await db.auth.signInWithPassword({})).error);
assert((await db.auth.signUp({})).error);
assert((await db.auth.exchangeCodeForSession("dummy")).error);
assert((await db.storage.from("private").createSignedUrl("secret")).error);
assert((await db.from("unknown")).error);
assert.deepEqual((await db.from("programs")).data, []);
assert.deepEqual(
  (await db.from("daily_stats").eq("user_id", REVIEW_UID).eq("day", "2027-01-01")).data.map(
    (row) => row.total_reps,
  ),
  [40],
);
assert.deepEqual(
  (await createReviewDb("2027-01-01").from("messages")).data,
  (await db.from("messages")).data,
);
const channel = db
  .channel("fixture")
  .on("postgres_changes", {}, () => {
    throw Error("No live callbacks");
  })
  .subscribe();
assert.equal(await db.removeChannel(channel), "ok");
console.log(
  "Deterministic synthetic account, actual local read/query behavior and all writes, real auth operations and storage refused",
);
