import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "../alo-store";
import { scopedStorageKey } from "../../integrations/supabase/backendScope";

type Phase = "off" | "loading" | "ready" | "slow" | "error";
type Status = { phase: Phase; loaded: number; total: number };
const OFF: Status = { phase: "off", loaded: 0, total: 96116188 };
let status = OFF;
let owner: string | null = null;
let epoch = -1;
let worker: Worker | null = null;
let initTimer: ReturnType<typeof setTimeout> | null = null;
let context: AudioContext | null = null;
let id = 0;
let active: Playback | null = null;
const listeners = new Set<() => void>();

type Callbacks = {
  onStart: () => void;
  onEnd: (failed: boolean) => void;
  onFallback: () => void;
};
type Playback = {
  id: number;
  callbacks: Callbacks;
  nodes: Set<AudioBufferSourceNode>;
  startTimer: ReturnType<typeof setTimeout>;
  endTimer: ReturnType<typeof setTimeout>;
  started: boolean;
  finished: boolean;
  next: number;
  rate: number;
};

const current = (expected: string | null) =>
  !!expected && owner === expected && getAloOwner() === expected && epoch === getAloOwnerEpoch();
const key = (userId: string) => scopedStorageKey("alo-mira-live-pocket-v1", userId);

function set(next: Status) {
  status = next;
  for (const listener of listeners) listener();
}
export const subscribePocketVoice = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export function getPocketVoiceStatus(expected: string): Status {
  return current(expected) ? status : OFF;
}
export function pocketVoiceEnabled(expected: string): boolean {
  if (typeof window === "undefined" || getAloOwner() !== expected) return false;
  try {
    return window.localStorage.getItem(key(expected)) === "on";
  } catch {
    return false;
  }
}

function silence(turn: Playback) {
  clearTimeout(turn.startTimer);
  clearTimeout(turn.endTimer);
  for (const source of turn.nodes) {
    source.onended = null;
    try {
      source.stop();
    } catch {
      /* already stopped */
    }
    source.disconnect();
  }
  turn.nodes.clear();
}
function dropWorker() {
  if (initTimer !== null) clearTimeout(initTimer);
  initTimer = null;
  worker?.terminate();
  worker = null;
}
export function closePocketVoice() {
  const turn = active;
  active = null;
  if (turn) silence(turn);
  dropWorker();
  const audio = context;
  context = null;
  if (audio) void audio.close().catch(() => {});
  owner = null;
  epoch = -1;
  set(OFF);
}
subscribeAloOwner(closePocketVoice);

function finish(turn: Playback, ok: boolean) {
  if (active !== turn) return;
  active = null;
  silence(turn);
  if (!ok) {
    dropWorker();
    if (owner && current(owner)) set({ ...OFF, phase: "error" });
  }
  if (!ok && !turn.started) turn.callbacks.onFallback();
  else turn.callbacks.onEnd(!ok);
}

function unlockAudio() {
  try {
    context ??= new AudioContext();
    void context.resume().catch(() => {});
  } catch {
    /* Prefer the established device voice when Web Audio is unavailable. */
  }
}

function prepare(expected: string) {
  if (getAloOwner() !== expected || !expected || typeof Worker === "undefined") return;
  if (!current(expected)) {
    closePocketVoice();
    owner = expected;
    epoch = getAloOwnerEpoch();
  }
  unlockAudio();
  if (worker) return;
  if (!context) {
    set({ ...OFF, phase: "error" });
    return;
  }
  set({ ...OFF, phase: "loading" });
  let instance: Worker;
  try {
    instance = new Worker(new URL("./pocket.worker.js", import.meta.url), { type: "module" });
    worker = instance;
  } catch {
    set({ ...OFF, phase: "error" });
    return;
  }
  const fails = () => {
    if (worker !== instance || !current(expected)) return;
    if (active) finish(active, false);
    else {
      dropWorker();
      set({ ...OFF, phase: "error" });
    }
  };
  initTimer = setTimeout(fails, 120000);
  instance.onerror = fails;
  instance.onmessage = ({ data }) => {
    if (worker !== instance || !current(expected)) return;
    if (data?.type === "progress" && status.phase === "loading") {
      const loaded = Number(data.loaded);
      if (Number.isFinite(loaded))
        set({
          phase: "loading",
          loaded: Math.max(status.loaded, Math.min(OFF.total, loaded)),
          total: OFF.total,
        });
    } else if (data?.type === "ready") {
      if (initTimer !== null) clearTimeout(initTimer);
      initTimer = null;
      // The exact model is measured on every device before we choose it for Live.
      const fast = Number.isFinite(data.rtf) && data.rtf <= 1.5 && data.firstMs <= 4000;
      set({ phase: fast ? "ready" : "slow", loaded: OFF.total, total: OFF.total });
      if (!fast) dropWorker();
    } else if (data?.type === "init-error") fails();
    else {
      const turn = active;
      if (!turn || turn.id !== data?.id) return;
      if (data.type === "audio") {
        const samples = data.audio;
        const audio = context;
        if (
          !(samples instanceof Float32Array) ||
          samples.length === 0 ||
          samples.length > 24000 * 4 ||
          !audio ||
          audio.state !== "running" ||
          samples.some((v) => !Number.isFinite(v))
        ) {
          finish(turn, false);
          return;
        }
        try {
          const buffer = audio.createBuffer(1, samples.length, 24000);
          buffer.copyToChannel(new Float32Array(samples), 0);
          const source = audio.createBufferSource();
          source.buffer = buffer;
          source.playbackRate.value = turn.rate;
          source.connect(audio.destination);
          const start = Math.max(audio.currentTime + 0.04, turn.next);
          turn.next = start + buffer.duration / turn.rate;
          turn.nodes.add(source);
          source.onended = () => {
            source.disconnect();
            turn.nodes.delete(source);
            if (turn.finished && turn.nodes.size === 0) finish(turn, true);
          };
          source.start(start);
          if (!turn.started) {
            clearTimeout(turn.startTimer);
            turn.started = true;
            turn.callbacks.onStart();
          }
        } catch {
          finish(turn, false);
        }
      } else if (data.type === "complete") {
        if (!data.ok || !turn.started) {
          finish(turn, false);
          return;
        }
        turn.finished = true;
        if (!turn.nodes.size) finish(turn, true);
      }
    }
  };
  instance.postMessage({ type: "init" });
}

/** Called only inside the user's Live start gesture. No download until device opt-in. */
export function preparePocketLive(expected: string) {
  if (pocketVoiceEnabled(expected)) prepare(expected);
}

/** Explicit choice in Live; the fallback remains the browser's normal selected voice. */
export function enablePocketVoice(expected: string): boolean {
  if (!expected || getAloOwner() !== expected || typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key(expected), "on");
  } catch {
    return false;
  }
  prepare(expected);
  return true;
}
export function disablePocketVoice(expected: string) {
  if (getAloOwner() !== expected) return;
  try {
    window.localStorage.removeItem(key(expected));
  } catch {
    /* still stop this session */
  }
  const turn = active;
  closePocketVoice();
  if (turn) {
    if (turn.started) turn.callbacks.onEnd(true);
    else turn.callbacks.onFallback();
  }
}
export async function removePocketVoiceDownload(expected: string) {
  if (getAloOwner() !== expected) return;
  disablePocketVoice(expected);
  if (typeof caches !== "undefined") await caches.delete("alo-pocket-de-e11ec07-v1");
}

/** Null means the existing system voice should speak. No text is sent across the network. */
export function speakPocketLive(
  expected: string,
  text: string,
  rate: number,
  callbacks: Callbacks,
): (() => void) | null {
  if (
    !current(expected) ||
    !worker ||
    status.phase !== "ready" ||
    !context ||
    context.state !== "running" ||
    active ||
    !text ||
    text.length > 2000
  )
    return null;
  const turn: Playback = {
    id: ++id,
    callbacks,
    nodes: new Set(),
    started: false,
    finished: false,
    next: context.currentTime,
    rate: Math.max(0.8, Math.min(1.2, rate)),
    startTimer: setTimeout(() => finish(turn, false), 7500),
    endTimer: setTimeout(() => finish(turn, false), 120000),
  };
  active = turn;
  try {
    worker.postMessage({ type: "generate", id: turn.id, text });
  } catch {
    active = null;
    silence(turn);
    dropWorker();
    if (current(expected)) set({ ...OFF, phase: "error" });
    return null;
  }
  return () => {
    if (active !== turn) return;
    active = null;
    silence(turn);
    // Terminating cancels computation even during a WASM call. The verified model remains cached.
    dropWorker();
    if (current(expected)) set(OFF);
  };
}
