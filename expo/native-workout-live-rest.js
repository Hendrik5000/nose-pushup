import { pauseWorkout } from "./workout-session";

/** A bounded, actively running rest is the only background timer eligible for opt-in. */
export function nativeLiveRestKey(session, wall) {
  const end = session?.restEndsAt;
  if (
    session?.phase !== "rest" ||
    typeof session.id !== "string" ||
    !session.id ||
    !Number.isInteger(session.currentSet) ||
    session.currentSet < 2 ||
    !Number.isSafeInteger(wall) ||
    !Number.isSafeInteger(end) ||
    end <= wall ||
    end - wall > 600_000
  )
    return null;
  return session.id + ":" + session.currentSet;
}

/** Never count an active set in the background. An opted-in rest keeps its
 * absolute deadline, but even that rest freezes the exercise session clock. */
export function pauseWorkoutForBackground(session, wall, liveKey) {
  const paused = pauseWorkout(session, wall);
  if (!liveKey || nativeLiveRestKey(session, wall) !== liveKey) return paused;
  return { ...paused, phase: "rest", restEndsAt: session.restEndsAt };
}
