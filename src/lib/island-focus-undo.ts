import {
  isValidFocusState,
  normalizeFocusState,
  stopFocus,
  type FocusState,
} from "./focus-mode";

export type IslandFocusStop = { before: FocusState; stopped: FocusState };

/** A displayed timer is a specific timer, not permission to stop any newer one. */
export function prepareIslandFocusStop(
  raw: unknown,
  expectedEndsAt: number,
  now = Date.now(),
): IslandFocusStop | null {
  if (!isValidFocusState(raw, now) || raw.endsAt !== expectedEndsAt || expectedEndsAt <= now)
    return null;
  const before = normalizeFocusState(raw, now);
  return { before, stopped: stopFocus(before) };
}

/** A delayed undo may only restore the exact stopped state it replaced. */
export function restoreIslandFocus(
  raw: unknown,
  change: IslandFocusStop,
  now = Date.now(),
): FocusState | null {
  if (
    !isValidFocusState(raw, now) ||
    !isValidFocusState(change.before, now) ||
    change.before.endsAt === null ||
    change.before.endsAt <= now ||
    JSON.stringify(normalizeFocusState(raw, now)) !== JSON.stringify(change.stopped)
  )
    return null;
  return normalizeFocusState(change.before, now);
}
