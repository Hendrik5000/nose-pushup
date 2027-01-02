import { countTrainingDayReps, getTrainingDayBounds, localDateKey } from "./training-dates";
import { getDashboardRecommendation, getQuickStartPlan } from "./workout-plans";

const validCount = (value) => Number.isSafeInteger(value) && value >= 0;
const validGoal = (value) => Number.isSafeInteger(value) && value >= 5 && value <= 500;
export function parseTrainingGoal(value) {
  if (typeof value !== "string" || !/^\d{1,4}$/.test(value.trim())) return null;
  const goal = Number(value);
  return validGoal(goal) ? goal : null;
}
export function stepTrainingGoal(goal, direction) {
  if (!validGoal(goal) || ![-1, 1].includes(direction)) return goal;
  const steps = goal / 5;
  return Math.min(
    500,
    Math.max(5, (direction > 0 ? Math.floor(steps) + 1 : Math.ceil(steps) - 1) * 5),
  );
}
const fail = (status) => ({ status });
async function verified(client, uid, current) {
  if (!current()) return false;
  const result = await client.auth.getUser();
  return current() && !result.error && result.data?.user?.id === uid;
}
function exerciseRow(value) {
  if (
    !value ||
    value.id !== "pushup" ||
    typeof value.name !== "string" ||
    !value.name.trim() ||
    (value.description !== null && typeof value.description !== "string") ||
    value.unit !== "reps" ||
    value.detection_type !== "touch"
  )
    return null;
  return {
    id: value.id,
    name: value.name,
    description: value.description,
    unit: value.unit,
    detection_type: value.detection_type,
  };
}
export function trainingOverviewData(uid, profile, workouts, exercise, now) {
  const goal = profile?.daily_goal;
  if (
    !profile ||
    profile.id !== uid ||
    !validGoal(goal) ||
    !Array.isArray(workouts) ||
    workouts.length > 500
  )
    return null;
  const best = profile.personal_bests?.pushup ?? profile.best_count ?? 0;
  if (!validCount(best) || !validCount(profile.current_streak ?? 0)) return null;
  const day = localDateKey(now);
  if (
    !workouts.every(
      (row) =>
        row?.user_id === uid &&
        row.exercise_id === "pushup" &&
        validCount(row.count) &&
        typeof row.created_at === "string" &&
        Number.isFinite(Date.parse(row.created_at)) &&
        localDateKey(new Date(row.created_at)) === day,
    )
  )
    return null;
  const done = countTrainingDayReps(workouts, now);
  if (!validCount(done)) return null;
  const quick = getQuickStartPlan({
    best,
    todayReps: done,
    streak: profile.current_streak ?? 0,
    goal,
  });
  // Missing genuine readiness is not a physiological score. Same Web base plan,
  // with an honest note; no extra inference or health data transfer.
  const plan = getDashboardRecommendation({ plan: quick, readinessAvailable: false });
  return { date: day, goal, done, plan, exercise: exerciseRow(exercise) };
}
export async function readNativeTrainingOverview(client, uid, current, now = new Date()) {
  try {
    if (!(await verified(client, uid, current))) return fail(current() ? "unavailable" : "stale");
    const { startInclusive, endExclusive } = getTrainingDayBounds(now);
    const [profile, workouts, exercise] = await Promise.all([
      client
        .from("profiles")
        .select("id,daily_goal,best_count,personal_bests,current_streak")
        .eq("id", uid)
        .maybeSingle(),
      client
        .from("workouts")
        .select("user_id,exercise_id,count,created_at")
        .eq("user_id", uid)
        .eq("exercise_id", "pushup")
        .gte("created_at", startInclusive)
        .lt("created_at", endExclusive)
        .limit(501),
      client
        .from("exercises")
        .select("id,name,description,unit,detection_type")
        .eq("id", "pushup")
        .maybeSingle(),
    ]);
    if (!(await verified(client, uid, current))) return fail(current() ? "unavailable" : "stale");
    if (profile.error || workouts.error) return fail("unavailable");
    const value = trainingOverviewData(
      uid,
      profile.data,
      workouts.data,
      exercise.error ? null : exercise.data,
      now,
    );
    return value ? { status: "ready", value } : fail("unavailable");
  } catch {
    return fail(current() ? "unavailable" : "stale");
  }
}
export async function saveNativeTrainingGoal(client, uid, current, expected, next) {
  if (!validGoal(expected) || !validGoal(next)) return fail("invalid");
  let sent = false;
  try {
    if (!(await verified(client, uid, current))) return fail(current() ? "unavailable" : "stale");
    if (expected !== next) {
      sent = true;
      const updated = await client
        .from("profiles")
        .update({ daily_goal: next })
        .eq("id", uid)
        .eq("daily_goal", expected)
        .select("id,daily_goal")
        .maybeSingle();
      if (!current()) return fail("stale");
      if (updated.error) return fail("unconfirmed");
      if (updated.data === null) return fail("conflict");
      if (updated.data?.id !== uid || updated.data?.daily_goal !== next) return fail("unconfirmed");
    }
    const observed = await client
      .from("profiles")
      .select("id,daily_goal")
      .eq("id", uid)
      .maybeSingle();
    if (!(await verified(client, uid, current))) return fail(current() ? "unconfirmed" : "stale");
    if (observed.error || observed.data?.id !== uid || observed.data?.daily_goal !== next)
      return fail(sent ? "unconfirmed" : "conflict");
    return { status: "saved", goal: next };
  } catch {
    return fail(!current() ? "stale" : sent ? "unconfirmed" : "unavailable");
  }
}
