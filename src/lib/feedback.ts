// Sound- und Vibrations-Feedback. Töne werden im Browser erzeugt (Web Audio API),
// es werden keine Audiodateien geladen.

const SOUND_KEY = "np-sound";
const HAPTICS_KEY = "np-haptics";

let ctx: AudioContext | null = null;

function readFlag(key: string): boolean {
  try {
    if (typeof window === "undefined") return true;
    const v = window.localStorage.getItem(key);
    return v === null ? true : v === "1";
  } catch {
    // Preferences are optional. If they cannot be read, do not trigger feedback.
    return false;
  }
}

export function isSoundEnabled() {
  return readFlag(SOUND_KEY);
}

export function isHapticsEnabled() {
  return readFlag(HAPTICS_KEY);
}

export function setSoundEnabled(on: boolean) {
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(SOUND_KEY, on ? "1" : "0");
  } catch {
    // Persisting an optional preference must not interrupt the calling flow.
  }
}

export function setHapticsEnabled(on: boolean) {
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(HAPTICS_KEY, on ? "1" : "0");
  } catch {
    // Persisting an optional preference must not interrupt the calling flow.
  }
}

function getCtx(): AudioContext | null {
  try {
    if (typeof window === "undefined") return null;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!ctx) ctx = new Ctor();
    if (ctx.state === "suspended") {
      // resume() can reject (for example, before a user gesture); always consume it.
      void Promise.resolve(ctx.resume()).catch(() => undefined);
    }
    return ctx;
  } catch {
    return null;
  }
}

type ToneOpts = {
  freq: number;
  duration: number;
  type?: OscillatorType;
  gain?: number;
  delay?: number;
  slideTo?: number;
};

function tone({ freq, duration, type = "sine", gain = 0.12, delay = 0, slideTo }: ToneOpts) {
  try {
    const audio = getCtx();
    if (!audio) return;
    const start = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const vol = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
    vol.gain.setValueAtTime(0.0001, start);
    vol.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    vol.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(vol).connect(audio.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  } catch {
    // Audio is a best-effort enhancement; never let it interrupt core flows.
  }
}

function vibrate(pattern: number | number[]) {
  try {
    if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
    if (!isHapticsEnabled()) return;
    navigator.vibrate(pattern);
  } catch {
    // Ignore unavailable or failing haptics APIs.
  }
}

/** Kurzer Klick bei jeder Wiederholung. */
export function feedbackRep(count?: number) {
  if (isSoundEnabled()) {
    // Jede 10. Wiederholung klingt etwas höher – hörbarer Meilenstein.
    const milestone = count != null && count % 10 === 0;
    tone({ freq: milestone ? 880 : 620, duration: 0.07, type: "square", gain: 0.07 });
  }
  vibrate(count != null && count % 10 === 0 ? [18, 40, 18] : 14);
}

/** Level-Up-Fanfare. */
export function feedbackLevelUp() {
  if (isSoundEnabled()) {
    tone({ freq: 523, duration: 0.14, type: "triangle" });
    tone({ freq: 659, duration: 0.14, type: "triangle", delay: 0.12 });
    tone({ freq: 784, duration: 0.3, type: "triangle", delay: 0.24 });
  }
  vibrate([30, 50, 30, 50, 80]);
}

/** Battle gewonnen. */
export function feedbackWin() {
  if (isSoundEnabled()) {
    tone({ freq: 440, duration: 0.12, type: "sawtooth", gain: 0.09 });
    tone({ freq: 660, duration: 0.12, type: "sawtooth", gain: 0.09, delay: 0.1 });
    tone({ freq: 880, duration: 0.35, type: "sawtooth", gain: 0.09, delay: 0.2 });
  }
  vibrate([40, 60, 120]);
}

/** Battle verloren / Ziel verfehlt. */
export function feedbackLose() {
  if (isSoundEnabled()) {
    tone({ freq: 320, duration: 0.35, type: "sine", gain: 0.08, slideTo: 140 });
  }
  vibrate([120]);
}

/** Streak gerettet / Ziel erreicht. */
export function feedbackSuccess() {
  if (isSoundEnabled()) {
    tone({ freq: 700, duration: 0.1, type: "sine" });
    tone({ freq: 1050, duration: 0.22, type: "sine", delay: 0.09 });
  }
  vibrate([25, 40, 25]);
}

/**
 * iPhones have no vibration for web pages, but a switch that changes ticks. A hidden one does
 * the same. Only works while a tap is being handled; elsewhere nothing happens.
 */
function tickSwitch() {
  try {
    if (typeof document === "undefined" || typeof navigator.vibrate === "function") return;
    if (!navigator.maxTouchPoints || !isHapticsEnabled()) return;
    const label = document.createElement("label");
    label.style.display = "none";
    label.setAttribute("aria-hidden", "true");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    label.append(input);
    label.addEventListener("click", (event) => event.stopPropagation());
    document.head.append(label);
    label.click();
    label.remove();
  } catch {
    // A tick is never worth an error.
  }
}

/** A short tactile acknowledgement without audio or a score event. */
export function feedbackTap() {
  vibrate(10);
  tickSwitch();
}

/** A choice has switched on: a second, softer beat after the tap. */
export function feedbackPick() {
  vibrate([6, 35, 16]);
}

/** A daily goal is reached: felt, not heard, because it can happen on any page. */
export function feedbackGoal() {
  vibrate([20, 45, 20]);
}
