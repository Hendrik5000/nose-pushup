import { finishWorkoutSet } from "./workout-session.ts";
import { getConfig } from "./exercises.ts";

export function countingMode(exercise) {
  if (exercise.detection_type === "timer" && exercise.unit === "seconds") return "timer";
  if (exercise.detection_type === "touch" && exercise.unit === "reps") return "touch";
  if (exercise.unit === "reps" && ["combo", "motion_vertical"].includes(exercise.detection_type))
    return exercise.detection_type;
  return "manual";
}

// Monotonic offsets only live in the active set. A restored session is paused.
export function beginCounting(session, mode, tick) {
  const carry = session.mode === mode && session.phase === "active" ? session.remainderMs || 0 : 0;
  return { ...session, mode, anchor: tick, previousTap: null, remainderMs: carry };
}

export function countWorkout(session, exercise, event, tick, wall) {
  if (
    session?.phase !== "active" ||
    session.mode !== countingMode(exercise) ||
    !Number.isFinite(tick) ||
    !Number.isFinite(session.anchor) ||
    tick < session.anchor
  )
    return session;
  let next;
  if (
    (event === "touch" && ["touch", "combo"].includes(session.mode)) ||
    (event === "motion" && ["motion_vertical", "combo"].includes(session.mode))
  ) {
    if (
      session.previousTap != null &&
      tick - session.previousTap < getConfig(exercise.id).minIntervalMs
    )
      return session;
    next = { ...session, previousTap: tick, currentReps: session.currentReps + 1 };
  } else if (event === "timer" && session.mode === "timer") {
    const elapsed = tick - session.anchor + (session.remainderMs || 0);
    const seconds = Math.floor(elapsed / 1000);
    if (seconds < 1) return session;
    next = {
      ...session,
      anchor: tick,
      remainderMs: elapsed % 1000,
      currentReps: session.currentReps + seconds,
    };
  } else return session;
  const cap = Math.min(session.plan.reps, 1000 - session.setReps.reduce((a, b) => a + b, 0));
  if (next.currentReps < cap) return next;
  return finishWorkoutSet({ ...next, currentReps: cap, remainderMs: 0 }, wall);
}
