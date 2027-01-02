const MAX_WINDOW_MS = 24 * 60 * 60 * 1000;
const MIN_WALL_MS = Date.UTC(2000, 0, 1);
const validWall = (wall) => Number.isSafeInteger(wall) && wall >= MIN_WALL_MS;

function intervalOf(session) {
  const v = session?.nativeInterval;
  if (
    !v ||
    v.version !== 1 ||
    typeof session.id !== "string" ||
    v.sessionId !== session.id ||
    !validWall(v.startMs) ||
    !validWall(v.lastMs) ||
    v.lastMs < v.startMs ||
    v.lastMs - v.startMs > MAX_WINDOW_MS ||
    (session.phase === "completed"
      ? !validWall(v.endMs) || v.endMs !== v.lastMs || v.endMs <= v.startMs
      : v.endMs !== null)
  )
    return null;
  return v;
}

const withoutInterval = (session) =>
  session?.nativeInterval == null ? session : { ...session, nativeInterval: null };

/** Only a newly started real native session can acquire its initial wall timestamp. */
export function beginNativeWorkoutInterval(session, wall) {
  if (
    !session ||
    session.phase !== "active" ||
    session.startedAt !== wall ||
    !validWall(wall) ||
    typeof session.id !== "string" ||
    session.currentSet !== 1 ||
    session.currentReps !== 0 ||
    !Array.isArray(session.setReps) ||
    session.setReps.length !== 0 ||
    session.elapsedBeforePauseMs !== 0
  )
    return withoutInterval(session);
  return {
    ...session,
    nativeInterval: { version: 1, sessionId: session.id, startMs: wall, lastMs: wall, endMs: null },
  };
}

/** Preserve a bounded real wall-clock history across actual transitions, never infer from duration. */
export function trackNativeWorkoutInterval(previous, next, wall) {
  if (!next || previous === next) return next;
  const v = intervalOf(previous);
  if (!v || previous.id !== next.id) return withoutInterval(next);
  if (previous.phase === "completed")
    return next.phase === "completed" ? { ...next, nativeInterval: v } : withoutInterval(next);
  if (!validWall(wall) || wall < v.lastMs || wall - v.startMs > MAX_WINDOW_MS)
    return withoutInterval(next);
  const completed = next.phase === "completed";
  if (completed && (previous.phase !== "active" || wall <= v.startMs)) return withoutInterval(next);
  return {
    ...next,
    nativeInterval: { ...v, lastMs: wall, endMs: completed ? wall : null },
  };
}

/** Restoration never makes a missing old start/end from the draft-write time. */
export function restoreNativeWorkoutInterval(session, savedAt, now) {
  const v = intervalOf(session);
  if (
    !v ||
    !validWall(savedAt) ||
    !validWall(now) ||
    savedAt < v.lastMs ||
    now < savedAt ||
    (v.endMs === null && now - v.startMs > MAX_WINDOW_MS)
  )
    return withoutInterval(session);
  return session;
}

/** Separate wall interval from active/counting duration, which can exclude pauses. */
export function nativeWorkoutWindow(session, now = Date.now()) {
  const v = intervalOf(session);
  if (session?.phase !== "completed" || !v || !validWall(now) || v.endMs > now) return null;
  return { startMs: v.startMs, endMs: v.endMs };
}
