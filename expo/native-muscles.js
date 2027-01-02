import { muscleStates, EXERCISE_FOR } from "./muscles";
import { loadWorkoutHistory, workoutHistoryStartDay, historyExercise } from "./workout-history";
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const result = (status) => ({ status, states: null });
export function muscleSource(rows, owner, since, now) {
  if (!Array.isArray(rows) || rows.length > 10000) throw Error("Unvollständiger Verlauf");
  const seen = new Set();
  for (const row of rows) {
    if (
      row?.user_id !== owner ||
      typeof row.id !== "string" ||
      !row.id ||
      seen.has(row.id) ||
      typeof row.exercise_id !== "string" ||
      !row.exercise_id ||
      !Number.isSafeInteger(row.count) ||
      row.count < 0 ||
      typeof row.created_at !== "string" ||
      !Number.isFinite(Date.parse(row.created_at))
    )
      throw Error("Ungültiger Trainingsverlauf");
    const date = new Date(row.created_at);
    if (date < since || date > now) throw Error("Trainingsdatum außerhalb des Zeitraums");
    seen.add(row.id);
  }
  return muscleStates(rows, now);
}
export async function readNativeMuscles(db, uid, current, now = new Date()) {
  if (typeof uid !== "string" || !uuid.test(uid) || !current()) return result("stale");
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) return result("failed");
  const since = new Date(workoutHistoryStartDay(35, now) + "T00:00:00");
  async function verify() {
    if (!current()) return "stale";
    try {
      const data = await db.auth.getUser();
      if (!current()) return "stale";
      if (data?.error || !data?.data?.user) return "failed";
      const u = data.data.user;
      if (u.id !== uid) return "stale";
      return u.is_anonymous === false ? "ready" : "guest";
    } catch {
      return current() ? "failed" : "stale";
    }
  }
  const initial = await verify();
  if (initial !== "ready") return result(initial);
  let blocked = "ready";
  try {
    const rows = await loadWorkoutHistory(
      async (from, to) => {
        if (from >= 10000) throw Error("Verlauf zu groß");
        blocked = await verify();
        if (blocked !== "ready") return { data: null, error: true };
        return db
          .from("workouts")
          .select("id,user_id,created_at,exercise_id,count")
          .eq("user_id", uid)
          .gte("created_at", since.toISOString())
          .lte("created_at", now.toISOString())
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, to);
      },
      () => !current(),
    );
    if (!current() || rows === null) return result("stale");
    if (blocked !== "ready") return result(blocked);
    const after = await verify();
    if (after !== "ready") return result(after);
    const states = muscleSource(rows, uid, since, now);
    return current() ? { status: "ready", states } : result("stale");
  } catch {
    return result(!current() ? "stale" : blocked !== "ready" ? blocked : "failed");
  }
}
// Web muscles.css interpolates warm/cold colours in OKLab, not sRGB.
function lab(l, c, h) {
  const r = (h * Math.PI) / 180;
  return [l, c * Math.cos(r), c * Math.sin(r)];
}
function srgb([l, a, b]) {
  const ll = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const mm = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const ss = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const values = [
    4.0767416621 * ll - 3.3077115913 * mm + 0.2309699292 * ss,
    -1.2684380046 * ll + 2.6097574011 * mm - 0.3413193965 * ss,
    -0.0041960863 * ll - 0.7034186147 * mm + 1.707614701 * ss,
  ];
  const hex = (v) => {
    const x = Math.max(0, Math.min(1, v));
    return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055))
      .toString(16)
      .padStart(2, "0");
  };
  return "#" + values.map(hex).join("");
}
export const muscleSkin = (light) => srgb(lab(light ? 0.86 : 0.44, 0.012, 60));
export function muscleColor(heat, light) {
  if (!Number.isFinite(heat)) heat = 0;
  heat = Math.max(0, Math.min(1, heat));
  const warm = light ? lab(0.62, 0.22, 27) : lab(0.68, 0.21, 30),
    cold = lab(light ? 0.78 : 0.52, 0.02, 250);
  return srgb(warm.map((v, i) => v * heat + cold[i] * (1 - heat)));
}

// One-shot navigation to the existing native exercise library, never start
// recording or create a workout. Keep intent scoped to the current account.
export function muscleExerciseIntent(exercise, account) {
  if (
    !account?.current() ||
    !uuid.test(account.owner) ||
    !Object.values(EXERCISE_FOR).includes(exercise)
  )
    return null;
  const item = historyExercise(exercise);
  return item.unit
    ? { id: exercise, owner: account.owner, epoch: account.epoch, query: item.name }
    : null;
}
export function takeMuscleExerciseIntent(ref, account) {
  if (!ref) return null;
  const intent = ref.current;
  ref.current = null;
  if (
    !intent ||
    !account?.current() ||
    intent.owner !== account.owner ||
    intent.epoch !== account.epoch
  )
    return null;
  const exact = muscleExerciseIntent(intent.id, account);
  return exact && exact.query === intent.query ? exact.query : null;
}
