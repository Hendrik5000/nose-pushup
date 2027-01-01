import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { prepareIslandFocusStop, restoreIslandFocus } from "./island-focus-undo";
import type { IslandItem } from "./island";
import { finishTask } from "./island-day";
import { ISLAND_CHANGED } from "./island-events";
import { focusExpired, normalizeFocusState, startFocus } from "./focus-mode";
import {
  longerTimer,
  readQuickTimes,
  startTimer,
  toggleTimer,
  toggleWatch,
  writeQuickTimes,
  type QuickTimes,
} from "./quick-timer";
import { readLocal, writeLocal } from "./local-store";
import { endMiraVoice, getMiraVoice, interruptMiraVoice } from "./mira-voice-session";
import { offerUndo } from "./undo";
import {
  extendWorkoutRest,
  readWorkoutSession,
  startWorkoutSet,
  workoutSessionStorageKey,
  writeWorkoutSession,
} from "./workout-session";

export type IslandAction = {
  label: string;
  run: () => void;
  /** It leads to its page afterwards. */
  opens?: boolean;
};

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

/** Goes on with the set, unless the workout has moved on elsewhere. */
function nextSet(userId: string, exercise: string, set: number) {
  const key = workoutSessionStorageKey(userId, exercise);
  const session = readWorkoutSession(window.localStorage, key);
  if (session?.phase === "rest" && session.currentSet === set)
    writeWorkoutSession(window.localStorage, key, startWorkoutSet(session));
  changed();
}

/** Once more, as long as before. A focus time started meanwhile stays as it is. */
function focusAgain() {
  const before = normalizeFocusState(readLocal<unknown>("focus", null));
  if (before.endsAt === null || focusExpired(before))
    writeLocal("focus", startFocus(Date.now(), before.options));
  changed();
}

/** Every change starts from what is stored right now. */
function quick(userId: string, change: (times: QuickTimes) => Partial<QuickTimes>) {
  writeQuickTimes(userId, change(readQuickTimes(userId)));
  changed();
}
function putAway(userId: string, which: keyof QuickTimes, name: string) {
  const before = readQuickTimes(userId)[which];
  if (!before) return;
  quick(userId, () => ({ [which]: null }));
  const epoch = getAloOwnerEpoch();
  offerUndo(name, () => {
    if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch)
      throw new Error("Konto gewechselt. Hier hat sich nichts geändert.");
    if (readQuickTimes(userId)[which]) throw new Error("Es läuft inzwischen schon etwas Neues.");
    quick(userId, () => ({ [which]: before }));
  });
}

export function beginTimer(userId: string, minutes: number) {
  if (getAloOwner() === userId) quick(userId, () => ({ timer: startTimer(minutes) }));
}
export function beginWatch(userId: string) {
  if (getAloOwner() === userId)
    quick(userId, () => ({ watch: { startedAt: Date.now(), before: 0 } }));
}

/** What can be done without leaving the page. The workout page itself is never open meanwhile. */
export function islandActions(item: IslandItem, userId: string): IslandAction[] {
  const epoch = getAloOwnerEpoch();
  const mine = (run: () => void) => () =>
    void (getAloOwner() === userId && getAloOwnerEpoch() === epoch && run());
  if (item.kind === "talk")
    return [
      ...(getMiraVoice().phase === "speaking"
        ? [{ label: "Mira unterbrechen", run: mine(() => void interruptMiraVoice()) }]
        : []),
      { label: "Gespräch beenden", run: mine(endMiraVoice) },
    ];
  if (item.kind === "focus") {
    if (!item.clock) return [{ label: "Noch einmal", run: mine(focusAgain) }];
    const { at } = item.clock;
    return [{ label: "Fokus beenden", run: mine(() => endFocus(at)) }];
  }
  if (item.kind === "workout" && item.nextSet) {
    const exercise = item.id.slice("workout-".length);
    const { clock, nextSet: set } = item;
    return [
      ...(clock
        ? [{ label: "+30 Sekunden", run: mine(() => longerBreak(userId, exercise, clock.at)) }]
        : []),
      {
        label: `Satz ${set} starten`,
        opens: true,
        run: mine(() => nextSet(userId, exercise, set)),
      },
    ];
  }
  if (item.kind === "timer") {
    if (item.over)
      return [
        {
          label: "Noch einmal",
          run: mine(() =>
            quick(userId, ({ timer }) => (timer ? { timer: startTimer(timer.all / 60_000) } : {})),
          ),
        },
        { label: "Fertig", run: mine(() => quick(userId, () => ({ timer: null }))) },
      ];
    return [
      {
        label: item.clock ? "Anhalten" : "Weiter",
        run: mine(() => quick(userId, ({ timer }) => (timer ? { timer: toggleTimer(timer) } : {}))),
      },
      {
        label: "+1 Minute",
        run: mine(() => quick(userId, ({ timer }) => (timer ? { timer: longerTimer(timer) } : {}))),
      },
      { label: "Beenden", run: mine(() => putAway(userId, "timer", "Timer beendet")) },
    ];
  }
  if (item.kind === "task" && item.taskStamp)
    return [
      {
        label: "Erledigt",
        run: mine(() => {
          try {
            finishTask(item, userId, epoch);
          } catch {
            // Changed elsewhere meanwhile: the island simply shows how it is now.
            changed();
          }
        }),
      },
    ];
  if (item.kind === "watch")
    return [
      {
        label: item.clock ? "Anhalten" : "Weiter",
        run: mine(() => quick(userId, ({ watch }) => (watch ? { watch: toggleWatch(watch) } : {}))),
      },
      { label: "Beenden", run: mine(() => putAway(userId, "watch", "Stoppuhr beendet")) },
    ];
  return [];
}
