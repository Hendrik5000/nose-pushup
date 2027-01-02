import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("./emulator-review-db.js", import.meta.url));
const { createReviewDb, REVIEW_UID, FRIEND_UID } = await import(
  "data:text/javascript;base64," + source.toString("base64")
);
const db = createReviewDb("2027-01-02");
const select = () => db.from("workouts").select("user_id,exercise_id,count,created_at");
const from = "2027-01-02T00:00:00.000Z";
const to = "2027-01-03T00:00:00.000Z";
const correct = (query) =>
  query
    .eq("user_id", REVIEW_UID)
    .eq("exercise_id", "pushup")
    .gte("created_at", from)
    .lt("created_at", to)
    .limit(501);
assert.deepEqual(await correct(select()), { data: [], error: null });
assert(
  (
    await select()
      .eq("user_id", FRIEND_UID)
      .eq("exercise_id", "pushup")
      .gte("created_at", from)
      .lt("created_at", to)
      .limit(501)
  ).error,
);
assert(
  (await select().eq("user_id", REVIEW_UID).gte("created_at", from).lt("created_at", to).limit(501))
    .error,
);
assert(
  (
    await select()
      .eq("user_id", REVIEW_UID)
      .eq("exercise_id", "pushup")
      .gte("created_at", from)
      .limit(501)
  ).error,
);
assert((await correct(select()).update({ count: 50 })).error);
assert((await correct(select()).range(0, 499)).error);
assert((await db.from("profiles").update({ daily_goal: 20 })).error);
console.log("7 read-only training fixture checks passed");
