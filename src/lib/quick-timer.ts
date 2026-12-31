import { scopedStorageKey } from "@/integrations/supabase/backendScope";

const MINUTE = 60_000;
export const TIMER_MINUTES = [1, 3, 5, 10, 20] as const;
const LONGEST = 24 * 60 * MINUTE;
/** So long a timer that is over still asks to be put away. */
const RINGS_FOR = 30 * MINUTE;

/** Either it runs towards `endsAt`, or it is stopped with `left` to go. */
export type QuickTimer = { all: number; endsAt: number | null; left: number };
/** `before` is the time from the stretches before the last stop. */
export type StopWatch = { startedAt: number | null; before: number };
export type QuickTimes = { timer: QuickTimer | null; watch: StopWatch | null };

const span = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

export function parseQuickTimes(raw: string | null, now = Date.now()): QuickTimes {
  let value: { timer?: Partial<QuickTimer> | null; watch?: Partial<StopWatch> | null } | null;
  try {
    value = JSON.parse(raw ?? "null");
  } catch {
    value = null;
  }
  const { timer, watch } = value && typeof value === "object" ? value : {};
  const goodTimer =
    timer &&
    span(timer.all) &&
    timer.all > 0 &&
    timer.all <= LONGEST &&
    span(timer.left) &&
    timer.left <= timer.all &&
    (timer.endsAt === null ||
      (span(timer.endsAt) && timer.endsAt <= now + timer.all && now - timer.endsAt < RINGS_FOR));
  const goodWatch =
    watch &&
    span(watch.before) &&
    (watch.startedAt === null ||
      (span(watch.startedAt) && watch.startedAt <= now && now - watch.startedAt < LONGEST));
  return {
    timer: goodTimer ? { all: timer.all!, endsAt: timer.endsAt!, left: timer.left! } : null,
    watch: goodWatch ? { startedAt: watch.startedAt!, before: watch.before! } : null,
  };
}

export const startTimer = (minutes: number, now = Date.now()): QuickTimer => ({
  all: minutes * MINUTE,
  endsAt: now + minutes * MINUTE,
  left: minutes * MINUTE,
});
export const isTimerOver = ({ endsAt }: QuickTimer, now = Date.now()) =>
  endsAt !== null && endsAt <= now;

export function toggleTimer(timer: QuickTimer, now = Date.now()): QuickTimer {
  if (timer.endsAt === null) return { ...timer, endsAt: now + timer.left };
  return isTimerOver(timer, now) ? timer : { ...timer, endsAt: null, left: timer.endsAt - now };
}
export function longerTimer(timer: QuickTimer, now = Date.now()): QuickTimer {
  if (isTimerOver(timer, now) || timer.all + MINUTE > LONGEST) return timer;
  return {
    all: timer.all + MINUTE,
    endsAt: timer.endsAt === null ? null : timer.endsAt + MINUTE,
    left: timer.left + MINUTE,
  };
}
export const watchTime = ({ startedAt, before }: StopWatch, now = Date.now()) =>
  before + (startedAt === null ? 0 : now - startedAt);
export const toggleWatch = (watch: StopWatch, now = Date.now()): StopWatch =>
  watch.startedAt === null
    ? { ...watch, startedAt: now }
    : { startedAt: null, before: watchTime(watch, now) };

const key = (userId: string) => scopedStorageKey("alo-quick-times", userId);
export function readQuickTimes(userId: string, now = Date.now()): QuickTimes {
  try {
    return parseQuickTimes(window.localStorage.getItem(key(userId)), now);
  } catch {
    return { timer: null, watch: null };
  }
}
export function writeQuickTimes(userId: string, change: Partial<QuickTimes>): boolean {
  try {
    const next = { ...readQuickTimes(userId), ...change };
    if (next.timer || next.watch) window.localStorage.setItem(key(userId), JSON.stringify(next));
    else window.localStorage.removeItem(key(userId));
    return true;
  } catch {
    return false;
  }
}
