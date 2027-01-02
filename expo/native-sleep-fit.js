import { historyExercise, loadWorkoutHistory } from "./workout-history";
import { localDateKey } from "./training-dates";
import { sleepAndTraining } from "./training-tools";

const uidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const result = (status) => ({ status, summary: null });
const validDay = (day) =>
  typeof day === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  Number.isFinite(Date.parse(day + "T12:00:00Z")) &&
  new Date(day + "T12:00:00Z").toISOString().slice(0, 10) === day;

export function summarizeNativeSleepFit(workouts, nights, uid, since, now) {
  const minimumDay = localDateKey(since),
    maximumDay = localDateKey(now);
  if (
    !Array.isArray(workouts) ||
    !Array.isArray(nights) ||
    workouts.length > 10000 ||
    nights.length > 91
  )
    throw Error("Incomplete history");
  const sleep = new Map(),
    reps = new Map(),
    seen = new Set(),
    seenDays = new Set();
  for (const row of nights) {
    if (
      row?.user_id !== uid ||
      !validDay(row.day) ||
      row.day < minimumDay ||
      row.day > maximumDay ||
      seenDays.has(row.day)
    )
      throw Error("Invalid health source");
    seenDays.add(row.day);
    if (row.sleep_min == null || row.sleep_min === 0) continue;
    if (!Number.isFinite(row.sleep_min) || row.sleep_min < 0 || row.sleep_min > 1440)
      throw Error("Invalid sleep value");
    sleep.set(row.day, row.sleep_min / 60);
  }
  for (const row of workouts) {
    if (
      row?.user_id !== uid ||
      typeof row.id !== "string" ||
      !row.id ||
      seen.has(row.id) ||
      typeof row.exercise_id !== "string" ||
      !Number.isSafeInteger(row.count) ||
      row.count < 0 ||
      typeof row.created_at !== "string" ||
      !Number.isFinite(Date.parse(row.created_at))
    )
      throw Error("Invalid workout source");
    seen.add(row.id);
    const date = new Date(row.created_at),
      day = localDateKey(date);
    if (date < since || date > now) throw Error("Workout outside requested range");
    if (historyExercise(row.exercise_id).unit !== "reps") continue;
    const sum = (reps.get(day) ?? 0) + row.count;
    if (!Number.isSafeInteger(sum)) throw Error("Invalid total");
    reps.set(day, sum);
  }
  return sleepAndTraining(
    [...reps].map(([date, count]) => ({
      date,
      reps: count,
      sleepHours: sleep.get(date) ?? null,
    })),
  );
}

/** A read-only native comparison using just the current owner's cloud entries.
 * The Web-only local sleep log deliberately is not read or guessed. */
export async function readNativeSleepFit(db, uid, current, now = new Date()) {
  if (typeof uid !== "string" || !uidPattern.test(uid) || !current()) return result("stale");
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) return result("failed");
  const since = new Date(now.getTime() - 90 * 86400000);
  async function verify() {
    if (!current()) return "stale";
    try {
      const r = await db.auth.getUser();
      if (!current()) return "stale";
      if (r?.error || !r?.data?.user) return "failed";
      if (r.data.user.id !== uid) return "stale";
      return r.data.user.is_anonymous === false ? "ready" : "guest";
    } catch {
      return current() ? "failed" : "stale";
    }
  }
  const before = await verify();
  if (before !== "ready") return result(before);
  try {
    let blocked = null;
    const workouts = await loadWorkoutHistory(
      async (from, to) => {
        if (from >= 10000) throw Error("History limit reached");
        blocked = await verify();
        if (blocked !== "ready") return { data: null, error: true };
        return db
          .from("workouts")
          .select("id,user_id,created_at,exercise_id,count")
          .eq("user_id", uid)
          .gte("created_at", since.toISOString())
          .lte("created_at", now.toISOString())
          .order("created_at")
          .order("id")
          .range(from, to);
      },
      () => !current(),
    );
    if (!current() || !workouts) return result("stale");
    if (blocked !== "ready") return result(blocked || "failed");
    const beforeSleep = await verify();
    if (beforeSleep !== "ready") return result(beforeSleep);
    const nights = await db
      .from("health_entries")
      .select("user_id,day,sleep_min")
      .eq("user_id", uid)
      .gte("day", localDateKey(since))
      .lte("day", localDateKey(now))
      .order("day")
      .limit(92);
    if (!current()) return result("stale");
    if (nights?.error) return result("failed");
    const after = await verify();
    if (after !== "ready") return result(after);
    const summary = summarizeNativeSleepFit(workouts, nights?.data, uid, since, now);
    return current() ? { status: "ready", summary } : result("stale");
  } catch {
    return result(current() ? "failed" : "stale");
  }
}
