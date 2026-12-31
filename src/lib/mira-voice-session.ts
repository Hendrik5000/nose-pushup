import type { MiraVoiceConversationPhase } from "./mira-voice-conversation";
import { createMiraVoiceTranscript } from "./mira-voice-transcript";

/**
 * The one conversation by voice. It lives outside of the page, so it can go on in small above the
 * other pages. Made small only by a tap, always visible on the island and over with one more tap.
 */
export type MiraVoiceSession = {
  open: boolean;
  /** Small on the island instead of the whole screen. */
  small: boolean;
  phase: MiraVoiceConversationPhase;
  error: string | null;
  /** The chat it is written down in. */
  chatId: string;
};
type Controller = { stop(): void; interruptSpeech(): void };
/** Hands the question to Mira and gives back what she reads out. */
type Ask = (transcript: string) => Promise<string | null>;

const CLOSED: MiraVoiceSession = {
  open: false,
  small: false,
  phase: "idle",
  error: null,
  chatId: "",
};
let state = CLOSED;
let controller: Controller | null = null;
let ask: Ask | null = null;
const listeners = new Set<() => void>();
export const miraVoiceTranscript = createMiraVoiceTranscript();

function set(next: Partial<MiraVoiceSession>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}
export const getMiraVoice = () => state;
export function subscribeMiraVoice(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Out of sight means the microphone is off: another app, a locked phone, a closed tab. */
const stopWhenHidden = () => {
  if (document.visibilityState === "hidden") stopMiraVoice();
};

export function openMiraVoice(chatId: string, answer: Ask) {
  stopMiraVoice();
  ask = answer;
  miraVoiceTranscript.clear();
  document.addEventListener("visibilitychange", stopWhenHidden);
  window.addEventListener("pagehide", stopMiraVoice);
  set({ ...CLOSED, open: true, chatId });
}
/** The microphone goes on. Only ever called by a tap. */
export function startMiraVoice(create: () => Controller & { start(): void }) {
  stopMiraVoice();
  if (!state.open) return;
  const next = create();
  controller = next;
  next.start();
}
export const askMiraByVoice: Ask = async (transcript) => (await ask?.(transcript)) ?? null;
/** The page that shows the chat now answers from here on. */
export function answerMiraVoice(answer: Ask) {
  if (state.open) ask = answer;
}
/** The microphone goes off, the conversation stays open. */
export function stopMiraVoice() {
  const old = controller;
  controller = null;
  old?.stop();
  if (state.phase !== "idle" || state.error) set({ phase: "idle", error: null });
}
export const interruptMiraVoice = () => controller?.interruptSpeech();
export const setMiraVoicePhase = (phase: MiraVoiceConversationPhase) => set({ phase });
export const setMiraVoiceError = (error: string | null) => set({ error });

export function makeMiraVoiceSmall(small: boolean) {
  if (state.open && state.small !== small) set({ small });
}
export function endMiraVoice() {
  stopMiraVoice();
  if (!state.open) return;
  ask = null;
  document.removeEventListener("visibilitychange", stopWhenHidden);
  window.removeEventListener("pagehide", stopMiraVoice);
  set(CLOSED);
}

const SMALL_STATUS: Record<MiraVoiceConversationPhase, string> = {
  connecting: "Mikrofon wird verbunden",
  preparing: "Mira spricht gleich",
  listening: "Mikrofon ist an",
  thinking: "Mira denkt nach",
  speaking: "Mira spricht",
  error: "Gespräch angehalten",
  idle: "Mikrofon ist aus",
};
export function miraVoiceItem({ open, small, phase }: MiraVoiceSession) {
  if (!open || !small) return null;
  return {
    id: "mira-voice",
    kind: "talk" as const,
    label: SMALL_STATUS[phase],
    detail: "Gespräch mit Mira",
    go: { talk: true as const },
  };
}
