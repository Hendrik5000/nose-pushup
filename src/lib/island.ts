import { alarmDays, getNextAlarmDate, readSavedAlarmSettings } from "./alarm";
import { readAloList } from "./alo-lists";
import { getAloOwner } from "./alo-store";
import type { AloToolId } from "./alo-tools";
import { DUEL_ROUNDS, type ArcadeRow } from "./arcade";
import { bossOf, type BossRow } from "./boss";
import { readyCapsules } from "./capsule";
import { chessDetail, isChessNow, readChessMatch, type ChessMatch } from "./chess-match";
import { focusOptions, focusRemainingMs, normalizeFocusState, type FocusState } from "./focus-mode";
import { readSoon } from "./island-day";
import { readLocal } from "./local-store";
import type { MiraMode } from "./mira-modes";
import { isTimerOver, readQuickTimes, watchTime, type QuickTimes } from "./quick-timer";
import { parseRaceRun, RACES, RACE_PARTS } from "./race";
import { readRunDraft } from "./run-draft";
import { historyExercise } from "./workout-history";
import { isWorkoutNow, readWorkoutSession, type WorkoutSession } from "./workout-session";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";
export { minimizedCallItem } from "./calls/minimized-audio-call";

/** Something that goes on or waits, and where a tap leads. */
export type IslandItem = {
  id: string;
  kind:
    | "focus"
    | "workout"
    | "race"
    | "agent"
    | "code"
    | "capsule"
    | "duel"
    | "boss"
    | "call"
    | "talk"
    | "chess"
    | "timer"
    | "watch"
    | "run"
    | "alarm"
    | "event"
    | "task"
    | "shopping"
    | "countdown"
    | "day";
  label: string;
  detail: string;
  /** A moment the clock counts from, or down to; `all` is how long the whole time takes. */
  clock?: { at: number; down: boolean; all?: number };
  /** How much is done, from 0 to 1, where something is counted. */
  done?: number;
  /** The set that can be started after the break. */
  nextSet?: number;
  /** Exact local task snapshot used by the completion action. */
  taskStamp?: string;
  /** It is over and says so until somebody puts it away. */
  over?: boolean;
  go:
    | { href: string }
    | { tool: AloToolId }
    | { workspace: "today" }
    | { activeCall: true }
    | { talk: true }
    /** It has no page of its own; all of it is on the island. */
    | { here: true };
};

export function workoutItem(
  exercise: string,
  session: WorkoutSession,
  now: number,
): IslandItem | null {
  const { phase, plan } = session;
  if (phase === "completed" || phase === "preparation") return null;
  const search = new URLSearchParams({ sets: String(plan.sets), rest_s: String(plan.restSeconds) });
  if (plan.reps !== null) search.set("reps", String(plan.reps));
  if (plan.title !== null) search.set("title", plan.title);
  const resting = phase === "rest" && session.restEndsAt! > now;
  const status =
    phase === "active"
      ? "aktiv"
      : resting
        ? "Pause"
        : phase === "rest"
          ? "Pause beendet"
          : "angehalten";
  return {
    id: `workout-${exercise}`,
    kind: "workout",
    label: historyExercise(exercise).name,
    detail: `Satz ${session.currentSet} von ${plan.sets}, ${status}`,
    ...(resting
      ? { clock: { at: session.restEndsAt!, down: true, all: plan.restSeconds * 1000 } }
      : {}),
    done: session.setReps.length / plan.sets,
    ...(phase === "rest" ? { nextSet: session.currentSet } : {}),
    go: { href: `/workout/${encodeURIComponent(exercise)}?${search}` },
  };
}

const minutes = (ms: number) => {
  const count = Math.round(ms / 60_000);
  return count === 1 ? "1 Minute" : `${count} Minuten`;
};

export function quickItems({ timer, watch }: QuickTimes, now: number): IslandItem[] {
  const items: IslandItem[] = [];
  if (timer) {
    const over = isTimerOver(timer, now);
    items.push({
      id: "timer",
      kind: "timer",
      label: over ? "Timer ist um" : "Timer",
      detail:
        timer.endsAt === null
          ? `Angehalten bei ${islandClock({ at: now + timer.left, down: true }, now)}`
          : minutes(timer.all),
      ...(over
        ? { over }
        : timer.endsAt === null
          ? { done: timer.left / timer.all }
          : { clock: { at: timer.endsAt, down: true, all: timer.all } }),
      go: { here: true },
    });
  }
  if (watch)
    items.push({
      id: "watch",
      kind: "watch",
      label: "Stoppuhr",
      detail:
        watch.startedAt === null
          ? `Angehalten bei ${islandClock({ at: now - watch.before, down: false }, now)}`
          : "Die Zeit läuft",
      ...(watch.startedAt === null
        ? {}
        : { clock: { at: now - watchTime(watch, now), down: false } }),
      go: { here: true },
    });
  return items;
}

/** The alarm clock only shows up in the last hour before it rings. */
export function alarmItem(
  settings: ReturnType<typeof readSavedAlarmSettings>,
  now: number,
): IslandItem | null {
  if (!settings?.enabled) return null;
  const later = settings.snoozeUntil ? Date.parse(settings.snoozeUntil) : NaN;
  const next = getNextAlarmDate(settings.time, new Date(now), alarmDays(settings))?.getTime();
  const at = later > now ? later : next;
  if (!at || at - now > 3_600_000) return null;
  const time = new Date(at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  return {
    id: "alarm",
    kind: "alarm",
    label: "Wecker",
    detail: later > now ? `Schlummert bis ${time} Uhr` : `Klingelt um ${time} Uhr`,
    clock: { at, down: true },
    go: { href: "/alarm" },
  };
}

const chessItem = (match: ChessMatch): IslandItem => ({
  id: "chess",
  kind: "chess",
  label: match.mode === "mira" ? "Schach gegen Mira" : "Schachpartie",
  detail: chessDetail(match),
  go: { href: "/games?game=chess" },
});

/** A route's query describes the workout plan, not a second page. */
export function isIslandItemOnPage({ go }: IslandItem, pathname: string): boolean {
  return "href" in go && go.href.split(/[?#]/, 1)[0] === pathname;
}

function attempt<T>(read: () => T, otherwise: T): T {
  try {
    return read();
  } catch {
    return otherwise;
  }
}

/** What goes on right now. Only read, and each source for itself. */
export function readRunning(
  userId: string,
  modes: ReadonlySet<MiraMode>,
  now = Date.now(),
): IslandItem[] {
  if (!userId || getAloOwner() !== userId) return [];
  const items = quickItems(readQuickTimes(userId, now), now);
  const focus = normalizeFocusState(readLocal<FocusState>("focus", { endsAt: null }), now);
  if (focusRemainingMs(focus, now) > 0)
    items.push({
      id: "focus",
      kind: "focus",
      label: "Fokus",
      detail: "Zeit zum Konzentrieren",
      clock: { at: focus.endsAt!, down: true, all: focusOptions(focus).duration * 60_000 },
      go: { workspace: "today" },
    });
  const run = attempt(
    () => parseRaceRun(window.sessionStorage.getItem(scopedStorageKey("alo-race", userId)), now),
    null,
  );
  if (run)
    items.push({
      id: "race",
      kind: "race",
      label: "Lauf und Kraft",
      detail: `${RACES[run.kind].label}, Teil ${Math.min(run.marks.length + 1, RACE_PARTS)} von ${RACE_PARTS}`,
      clock: { at: run.startedAt, down: false },
      done: Math.min(1, run.marks.length / RACE_PARTS),
      go: { tool: "race" },
    });
  const open = attempt(() => readRunDraft(userId, now), null);
  if (open)
    items.push({
      id: "run",
      kind: "run",
      label: "Offener Lauf",
      detail: `${(open.distance / 1000).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km, wartet auf dich`,
      ...(open.goal > 0 ? { done: Math.min(1, open.distance / 1000 / open.goal) } : {}),
      go: { href: "/run" },
    });
  const start = `np-workout-session:${userId}:`;
  attempt(() => {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key?.startsWith(start)) continue;
      const exercise = key.slice(start.length);
      // One from days ago is still kept on its page, but it no longer goes on.
      if (!isWorkoutNow(userId, exercise, now)) continue;
      const session = readWorkoutSession(window.localStorage, key);
      const item = session && workoutItem(exercise, session, now);
      if (item) items.push(item);
    }
  }, undefined);
  const alarm = attempt(() => alarmItem(readSavedAlarmSettings(userId), now), null);
  if (alarm) items.push(alarm);
  items.push(...readSoon(userId, now));
  const match = attempt(() => readChessMatch(userId), null);
  if (match && isChessNow(match, now)) items.push(chessItem(match));
  if (modes.has("agent"))
    items.push({
      id: "agent",
      kind: "agent",
      label: "Mira arbeitet",
      detail: "Dein Auftrag läuft",
      go: { href: "/mira-agent" },
    });
  if (modes.has("code"))
    items.push({
      id: "code",
      kind: "code",
      label: "Alo Code arbeitet",
      detail: "Dein Auftrag läuft",
      go: { href: "/alo-code" },
    });
  return items;
}

/** Friends who already played today's duel while the own one is still open. */
export function openDuel(rows: readonly ArcadeRow[], today: string): string[] {
  const duels = rows.filter((row) => row.kind === "duel" && row.day === today);
  return duels.some((row) => !row.who) ? [] : [...new Set(duels.map((row) => row.who))];
}

/** What waits until somebody has time for it. It never pushes itself into the island. */
export function readWaiting(userId: string, today: string, now = Date.now()): IslandItem[] {
  if (!userId || getAloOwner() !== userId) return [];
  const items: IslandItem[] = [];
  const capsules = attempt(() => readyCapsules(readAloList("capsule", userId), today), []);
  if (capsules.length)
    items.push({
      id: "capsule",
      kind: "capsule",
      label: capsules.length === 1 ? "Eine Zeitkapsel" : `${capsules.length} Zeitkapseln`,
      detail: "Jetzt öffnen",
      go: { tool: "capsule" },
    });
  const friends = attempt(() => openDuel(readAloList("arcade", userId), today), []);
  if (friends.length)
    items.push({
      id: "duel",
      kind: "duel",
      label: "Tagesduell",
      detail: `${friends[0]} hat schon ${DUEL_ROUNDS.length} Runden gespielt`,
      go: { tool: "duel" },
    });
  const fight = attempt<BossRow | undefined>(
    () => readAloList("boss", userId).find((row) => !row.beaten),
    undefined,
  );
  if (fight)
    items.push({
      id: "boss",
      kind: "boss",
      label: bossOf(fight.boss).name,
      detail: "Der Kampf läuft noch",
      go: { tool: "boss" },
    });
  const match = attempt(() => readChessMatch(userId), null);
  if (match && !isChessNow(match, now)) items.push(chessItem(match));
  return items;
}

/** The part of the ring that is drawn; without anything counted there is none. */
export function islandPart({ clock, done }: IslandItem, now: number): number | null {
  if (clock?.down && clock.all) return Math.min(1, Math.max(0, (clock.at - now) / clock.all));
  return done ?? null;
}

/** The next moment at which a time that runs down is over. */
export function nextEnd(items: readonly IslandItem[], now: number): number | null {
  const ends = items.flatMap(({ clock }) => (clock?.down && clock.at > now ? [clock.at] : []));
  return ends.length ? Math.min(...ends) : null;
}

/** What has just come to its end by itself and is worth a word. Only says what is known. */
export function justEnded(
  before: readonly IslandItem[],
  next: readonly IslandItem[],
  now: number,
): IslandItem | null {
  const gone = before.filter(({ id }) => !next.some((item) => item.id === id));
  // Ended by hand, the focus time would still have some seconds left.
  const focus = gone.find(({ kind, clock }) => kind === "focus" && clock && clock.at <= now);
  if (focus)
    return {
      ...focus,
      clock: undefined,
      over: true,
      label: "Fokuszeit ist um",
      detail: "Zeit für eine Pause",
    };
  const order = gone.find(({ kind }) => kind === "agent" || kind === "code");
  return order
    ? { ...order, over: true, label: "Auftrag beendet", detail: "Antippen und ansehen" }
    : null;
}

export function islandClock({ at, down }: { at: number; down: boolean }, now: number): string {
  const all = Math.max(0, down ? Math.ceil((at - now) / 1000) : Math.floor((now - at) / 1000));
  const [hours, minutes] = [Math.floor(all / 3600), Math.floor(all / 60) % 60];
  const seconds = String(all % 60).padStart(2, "0");
  return hours
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`;
}
