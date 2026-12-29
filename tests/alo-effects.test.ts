import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isSlowSample,
  isWeakDevice,
  SLOW_SCROLL_KEY,
  watchScrollPace,
  type EffectsPreference,
} from "../src/lib/alo-effects";
import { normalizeA11yPrefs } from "../src/lib/alo-preferences";

test("only really weak devices count as weak, and unknown ones do not", () => {
  assert.equal(isWeakDevice({ deviceMemory: 2, hardwareConcurrency: 8 }), true);
  assert.equal(isWeakDevice({ deviceMemory: 4, hardwareConcurrency: 4 }), false);
  assert.equal(isWeakDevice({ hardwareConcurrency: 2 }), true);
  assert.equal(isWeakDevice({}), false);
});

test("a single long pause and a phone that saves power are not slow", () => {
  assert.equal(isSlowSample([...Array(29).fill(16), 900]), false);
  assert.equal(isSlowSample(Array(30).fill(33.3)), false);
  assert.equal(isSlowSample(Array(30).fill(50)), true);
  assert.equal(isSlowSample(Array(10).fill(50)), false);
});

test("older saved wishes stay and get the automatic choice", () => {
  assert.deepEqual(normalizeA11yPrefs({ textScale: "gross", motion: "reduced" }), {
    textScale: "gross",
    motion: "reduced",
    contrast: "standard",
    effects: "auto",
  });
  assert.equal(normalizeA11yPrefs({ effects: "full" }).effects, "full");
  assert.equal(normalizeA11yPrefs({ effects: "x" }).effects, "auto");
});

/** A page whose pictures take `pace` ms each while it is scrolled. */
function scrolled(pace: number, wish: EffectsPreference, pictures = 200) {
  const dataset: Record<string, string> = {};
  const listeners = new Map<string, () => void>();
  const stored = new Map<string, string>();
  let clock = 0;
  let next: ((now: number) => void) | null = null;
  const fakes: Record<string, unknown> = {
    document: {
      hidden: false,
      documentElement: { dataset },
      addEventListener: (name: string, run: () => void) => void listeners.set(name, run),
      removeEventListener: (name: string) => void listeners.delete(name),
    },
    window: {
      sessionStorage: {
        getItem: (key: string) => stored.get(key) ?? null,
        setItem: (key: string, value: string) => void stored.set(key, value),
      },
    },
    navigator: { deviceMemory: 8, hardwareConcurrency: 8 },
    performance: { now: () => clock },
    requestAnimationFrame: (run: (now: number) => void) => {
      next = run;
      return 1;
    },
    cancelAnimationFrame: () => void (next = null),
  };
  const before = Object.keys(fakes).map(
    (key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const,
  );
  for (const [key, value] of Object.entries(fakes))
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  try {
    const stop = watchScrollPace(() => wish);
    for (let picture = 0; picture < pictures; picture++) {
      listeners.get("scroll")?.();
      clock += pace;
      const run = next as ((now: number) => void) | null;
      next = null;
      run?.(clock);
    }
    const watching = listeners.has("scroll");
    stop();
    assert.equal(listeners.size, 0);
    return { effects: dataset.aloEffects, kept: stored.get(SLOW_SCROLL_KEY), watching };
  } finally {
    for (const [key, descriptor] of before) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

test("effects go once scrolling stutters for a while, and the watching ends", () => {
  assert.deepEqual(scrolled(60, "auto"), { effects: "reduced", kept: "1", watching: false });
  const still = { effects: undefined, kept: undefined, watching: true };
  assert.deepEqual(scrolled(16, "auto"), still);
  assert.deepEqual(scrolled(60, "auto", 25), still);
  assert.deepEqual(scrolled(60, "full"), still);
});
