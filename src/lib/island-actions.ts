import { getAloOwner } from "./alo-store";
import { normalizeFocusState, stopFocus, type FocusState } from "./focus-mode";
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

function endFocus() {
  const before = normalizeFocusState(readLocal<FocusState>("focus", { endsAt: null }));
  if (before.endsAt === null || !writeLocal("focus", stopFocus(before))) return;
  changed();
  offerUndo("Fokus beendet", () => {
    writeLocal("focus", before);
    changed();
  });
}

function longerBreak(userId: string, exercise: string) {
  const key = workoutSessionStorageKey(userId, exercise);
  const session = readWorkoutSession(window.localStorage, key);
  if (session?.phase !== "rest" || session.restEndsAt! <= Date.now()) return;
  writeWorkoutSession(window.localStorage, key, extendWorkoutRest(session, 30));
  changed();
}

/** What can be done without leaving the page. The workout page itself is never open meanwhile. */
export function islandAction(item: IslandItem, userId: string): IslandAction | null {
  const mine = (run: () => void) => () => void (getAloOwner() === userId && run());
  if (item.kind === "talk") return { label: "Gespräch beenden", run: endMiraVoice };
  if (item.kind === "focus" && item.clock) return { label: "Fokus beenden", run: mine(endFocus) };
  if (item.kind === "workout" && item.clock)
    return {
      label: "30 Sekunden mehr Pause",
      run: mine(() => longerBreak(userId, item.id.slice("workout-".length))),
    };
  return null;
}
