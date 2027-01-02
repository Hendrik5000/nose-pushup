const MAX_WINDOW_MS = 24 * 60 * 60 * 1000;
const MIN_WALL_MS = Date.UTC(2000, 0, 1);
const validWall = (wall) => Number.isSafeInteger(wall) && wall >= MIN_WALL_MS;
const validOffset = (minutes) =>
  Number.isSafeInteger(minutes) && minutes >= -1080 && minutes <= 1080;
const offsetAtEvent = (wall) => -new Date(wall).getTimezoneOffset();

function intervalOf(session) {
  const v = session?.nativeInterval;
  if (
    !v ||
    ![1, 2].includes(v.version) ||
    typeof session.id !== "string" ||
    v.sessionId !== session.id ||
    !validWall(v.startMs) ||
    !validWall(v.lastMs) ||
    v.lastMs < v.startMs ||
    v.lastMs - v.startMs > MAX_WINDOW_MS ||
    (session.phase === "completed"
      ? !validWall(v.endMs) || v.endMs !== v.lastMs || v.endMs <= v.startMs
      : v.endMs !== null) ||
    (v.version === 2 &&
      (!validOffset(v.startOffset) ||
        (session.phase === "completed" ? !validOffset(v.endOffset) : v.endOffset !== null)))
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
  const startOffset = offsetAtEvent(wall);
  if (!validOffset(startOffset)) return withoutInterval(session);
  return {
    ...session,
    nativeInterval: {
      version: 2,
      sessionId: session.id,
      startMs: wall,
      lastMs: wall,
      endMs: null,
      startOffset,
      endOffset: null,
    },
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
  const endOffset = completed && v.version === 2 ? offsetAtEvent(wall) : null;
  if (completed && v.version === 2 && !validOffset(endOffset)) return withoutInterval(next);
  return {
    ...next,
    nativeInterval: {
      ...v,
      lastMs: wall,
      endMs: completed ? wall : null,
      ...(v.version === 2 ? { endOffset } : {}),
    },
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

/** Only sessions that recorded both real endpoint offsets can leave Alo. */
export function nativeWorkoutExportWindow(session, now = Date.now()) {
  const window = nativeWorkoutWindow(session, now);
  const v = intervalOf(session);
  if (!window || v?.version !== 2) return null;
  return { ...window, startOffset: v.startOffset, endOffset: v.endOffset };
}
