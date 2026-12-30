import { useSyncExternalStore } from "react";

const NO_VOICES: SpeechSynthesisVoice[] = [];
let known: SpeechSynthesisVoice[] = NO_VOICES;

/** What reads out on this device; null where the browser cannot speak. */
export const deviceSpeech = () =>
  typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;

/** Browsers name their voices late, and hand out a new list each time they are asked. */
function voicesNow() {
  const now = deviceSpeech()?.getVoices() ?? NO_VOICES;
  if (now.length !== known.length || now.some((voice, index) => voice !== known[index]))
    known = now;
  return known;
}
function onVoices(listener: () => void) {
  const device = deviceSpeech();
  device?.addEventListener?.("voiceschanged", listener);
  return () => device?.removeEventListener?.("voiceschanged", listener);
}

/** The voices of this device, as soon as it names them. */
export const useDeviceVoices = () => useSyncExternalStore(onVoices, voicesNow, () => NO_VOICES);
