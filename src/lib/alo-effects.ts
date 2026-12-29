/**
 * Fewer costly effects on devices that cannot keep up. Blurred glass behind every card is the
 * most expensive thing Alo draws; without it the same surfaces are simply solid. Nothing a
 * person can read or use changes. Who chooses "Volle Effekte" always keeps them.
 */
export type EffectsPreference = "auto" | "full" | "reduced";

/** Remembered until the app is closed, so the look does not switch back and forth. */
export const SLOW_SCROLL_KEY = "alo-effects-slow";
/** At most this much memory (GB) or this many processor cores: start with fewer effects. */
export const WEAK_DEVICE_LIMIT = 2;

const FRAMES_PER_SAMPLE = 30;
/** Below 25 pictures per second. A phone that saves power draws 30 and is not meant. */
const SLOW_FRAME_MS = 40;
const SLOW_SAMPLES = 2;

export function isWeakDevice({
  deviceMemory,
  hardwareConcurrency,
}: {
  deviceMemory?: number;
  hardwareConcurrency?: number;
}): boolean {
  return [deviceMemory, hardwareConcurrency].some(
    (amount) => typeof amount === "number" && amount > 0 && amount <= WEAK_DEVICE_LIMIT,
  );
}

/** The middle value: one long pause, such as a page that loads, does not count. */
export function isSlowSample(frames: readonly number[]): boolean {
  if (frames.length < FRAMES_PER_SAMPLE) return false;
  return [...frames].sort((a, b) => a - b)[frames.length >> 1] > SLOW_FRAME_MS;
}

function scrolledSlowly(): boolean {
  try {
    return window.sessionStorage.getItem(SLOW_SCROLL_KEY) === "1";
  } catch {
    return false;
  }
}

export function wantsFewerEffects(preference: EffectsPreference): boolean {
  if (preference !== "auto") return preference === "reduced";
  return isWeakDevice(navigator) || scrolledSlowly();
}

/** The start script does the same before the first picture (start-script.ts). */
export function applyEffects(preference: EffectsPreference): void {
  const { dataset } = document.documentElement;
  if (wantsFewerEffects(preference)) dataset.aloEffects = "reduced";
  else delete dataset.aloEffects;
}

/**
 * Watches how fluently the page scrolls; a page at rest says nothing about a device. After two
 * slow samples the effects go. Stops by itself then.
 */
export function watchScrollPace(preference: () => EffectsPreference): () => void {
  let frame = 0;
  let last = 0;
  let scrolledAt = 0;
  let slow = 0;
  let frames: number[] = [];

  const rest = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    frames = [];
  };
  const stop = () => {
    rest();
    document.removeEventListener("scroll", onScroll, true);
    document.removeEventListener("visibilitychange", rest);
  };
  const measure = (now: number) => {
    frames.push(now - last);
    last = now;
    if (frames.length >= FRAMES_PER_SAMPLE) {
      slow = isSlowSample(frames) ? slow + 1 : 0;
      rest();
      if (slow < SLOW_SAMPLES) return;
      try {
        window.sessionStorage.setItem(SLOW_SCROLL_KEY, "1");
      } catch {
        // Without storage it is measured again next time.
      }
      stop();
      document.documentElement.dataset.aloEffects = "reduced";
      return;
    }
    // Nothing moves any more: what follows would only be the pace of a still picture.
    if (now - scrolledAt > 250) return rest();
    frame = requestAnimationFrame(measure);
  };
  function onScroll() {
    scrolledAt = performance.now();
    if (frame || document.hidden) return;
    if (preference() !== "auto" || wantsFewerEffects("auto")) return;
    frame = requestAnimationFrame((now) => {
      last = now;
      frame = requestAnimationFrame(measure);
    });
  }
  document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  document.addEventListener("visibilitychange", rest);
  return stop;
}
