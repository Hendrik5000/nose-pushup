import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { prepareIslandFocusStop, restoreIslandFocus } from "./island-focus-undo";
import type { IslandItem } from "./island";
import { ISLAND_CHANGED } from "./island-events";
import { readLocal, writeLocal } from "./local-store";
import { endMiraVoice } from "./mira-voice-session";
import { offerUndo } from "./undo";
import {
  extendWorkoutRest,
  readWorkoutSession,
  workoutSessionStorageKey,
  writeWorkoutSession,
} from "./workout-session";

export type IslandAction = { label: string; run: () => void };

const changed = () => window.dispatchEvent(new Event(ISLAND_CHANGED));

function endFocus(expectedEndsAt: number) {
  const owner = getAloOwner();
  const epoch = getAloOwnerEpoch();
  const change = prepareIslandFocusStop(readLocal<unknown>("focus", null), expectedEndsAt);
  if (!change || !writeLocal("focus", change.stopped)) {
    changed();
    return;
  }
  changed();
  offerUndo("Fokus beendet", () => {
    if (getAloOwner() !== owner || getAloOwnerEpoch() !== epoch)
      throw new Error("Konto gewechselt. Die Fokuszeit bleibt unverändert.");
    const restored = restoreIslandFocus(readLocal<unknown>("focus", null), change);
    if (!restored) throw new Error("Die Fokuszeit wurde inzwischen geändert oder ist abgelaufen.");
    if (!writeLocal("focus", restored))
      throw new Error("Fokuszeit konnte nicht wiederhergestellt werden.");
    changed();
  });
}

function longerBreak(userId: string, exercise: string, expectedEndsAt: number) {
  const key = workoutSessionStorageKey(userId, exercise);
  const session = readWorkoutSession(window.localStorage, key);
  if (
    session?.phase !== "rest" ||
    session.restEndsAt !== expectedEndsAt ||
    expectedEndsAt <= Date.now()
  ) {
    changed();
    return;
  }
  writeWorkoutSession(window.localStorage, key, extendWorkoutRest(session, 30));
  changed();
}

/** What can be done without leaving the page. The workout page itself is never open meanwhile. */
export function islandAction(item: IslandItem, userId: string): IslandAction | null {
  const epoch = getAloOwnerEpoch();
  const mine = (run: () => void) => () =>
    void (getAloOwner() === userId && getAloOwnerEpoch() === epoch && run());
  if (item.kind === "talk") return { label: "Gespräch beenden", run: mine(endMiraVoice) };
  if (item.kind === "focus" && item.clock) {
    const at = item.clock.at;
    return { label: "Fokus beenden", run: mine(() => endFocus(at)) };
  }
  if (item.kind === "workout" && item.clock) {
    const at = item.clock.at;
    return {
      label: "30 Sekunden mehr Pause",
      run: mine(() => longerBreak(userId, item.id.slice("workout-".length), at)),
    };
  }
  return null;
}
