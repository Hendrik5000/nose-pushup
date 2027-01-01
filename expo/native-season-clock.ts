import {
  seasonAt,
  seasonCountdown,
  seasonRange,
  seasonRefreshDelay,
  upcomingSeasons,
  SEASON_DESCRIPTIONS,
} from "./season-events.ts";

type Clock = {
  now: () => number;
  schedule: (tick: () => void, delay: number) => ReturnType<typeof setTimeout>;
  cancel: (timer: ReturnType<typeof setTimeout>) => void;
};

export function nativeSeasonSnapshot(now: number) {
  if (!Number.isFinite(now)) return null;
  try {
    const active = seasonAt(now);
    const upcoming = upcomingSeasons(now).map((event) => ({
      ...event,
      range: seasonRange(event),
    }));
    return {
      active: active
        ? {
            ...active,
            range: seasonRange(active),
            description:
              active.id === "new-year" && now < (active.midnight ?? Infinity)
                ? `Countdown: ${seasonCountdown(now, active)}`
                : SEASON_DESCRIPTIONS[active.id],
          }
        : null,
      upcoming,
      delay: seasonRefreshDelay(now, active),
    };
  } catch {
    // Older runtimes without Berlin civil-date support must not invent dates.
    return null;
  }
}

/** At most one timer while the app is visible. An obsolete callback cannot restart the clock. */
export function createNativeSeasonClock(
  clock: Clock,
  publish: (snapshot: ReturnType<typeof nativeSeasonSnapshot>) => void,
) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let generation = 0;
  let visible = false;
  function cancel() {
    generation++;
    if (timer !== null) clock.cancel(timer);
    timer = null;
  }
  function resume() {
    cancel();
    visible = true;
    const issued = generation;
    function tick() {
      if (!visible || issued !== generation) return;
      timer = null;
      const snapshot = nativeSeasonSnapshot(clock.now());
      publish(snapshot);
      if (!visible || issued !== generation || !snapshot) return;
      timer = clock.schedule(tick, snapshot.delay);
    }
    tick();
  }
  function pause() {
    visible = false;
    cancel();
  }
  return { resume, pause };
}
