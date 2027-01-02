import { nativeWorkoutExportWindow } from "./native-workout-interval.js";

export const WRITE_EXERCISE = "android.permission.health.WRITE_EXERCISE";
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

/** No account ID, exercise notes, reps, or proprietary labels enter Health Connect. */
export function workoutHealthPayload(session, now = Date.now()) {
  const window = nativeWorkoutExportWindow(session, now);
  if (
    !window ||
    !UUID.test(session.id) ||
    !Array.isArray(session.setReps) ||
    !session.setReps.length ||
    !session.setReps.every((n) => Number.isSafeInteger(n) && n >= 0) ||
    !session.setReps.some((n) => n > 0) ||
    session.setReps.reduce((a, b) => a + b, 0) > 1000
  )
    return null;
  return { id: session.id, ...window };
}

const validPayload = (p) =>
  p &&
  Object.keys(p).length === 5 &&
  typeof p.id === "string" &&
  UUID.test(p.id) &&
  Number.isSafeInteger(p.startMs) &&
  Number.isSafeInteger(p.endMs) &&
  p.startMs >= Date.UTC(2000, 0, 1) &&
  p.endMs > p.startMs &&
  p.endMs <= Date.now() &&
  p.endMs - p.startMs <= 86400000 &&
  [p.startOffset, p.endOffset].every((v) => Number.isSafeInteger(v) && Math.abs(v) <= 1080);

/** Invoke only after the user explicitly confirms this exact window. */
export async function exportWorkoutHealth({
  payload,
  owner,
  current,
  identity,
  request,
  ready,
  write,
}) {
  if (!validPayload(payload) || !owner || !current()) return "stale";
  try {
    if ((await identity()) !== owner || !current()) return "stale";
    if (!(await request()) || !current()) return current() ? "denied" : "stale";
    if ((await identity()) !== owner || !current()) return "stale";
    if (!(await ready()) || !current()) return current() ? "denied" : "stale";
    const result = await write(payload);
    if (!current()) return "stale";
    return result === true ? "saved" : "failed";
  } catch {
    return current() ? "failed" : "stale";
  }
}
