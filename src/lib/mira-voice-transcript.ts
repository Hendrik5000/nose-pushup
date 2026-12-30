export type MiraVoiceLine = { id: number; from: "you" | "mira"; text: string };

export type MiraVoiceTranscriptState = {
  lines: readonly MiraVoiceLine[];
  /** What is being understood right now, not sent yet. */
  heard: string;
  /** How far the last answer has been spoken, in characters. Null: the voice does not say. */
  said: number | null;
  /** Goes up with every word the browser reports, from either side. */
  beat: number;
};

const EMPTY: MiraVoiceTranscriptState = { lines: [], heard: "", said: null, beat: 0 };

/**
 * The words of one conversation by voice. They change several times a second, so they live outside
 * the page: only the transcript is drawn again, not the whole chat behind it.
 */
export function createMiraVoiceTranscript() {
  let state = EMPTY;
  const listeners = new Set<() => void>();
  const set = (next: Partial<MiraVoiceTranscriptState>) => {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  };
  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    clear: () => set(EMPTY),
    hear(heard: string) {
      if (heard !== state.heard) set({ heard, beat: heard ? state.beat + 1 : state.beat });
    },
    add(from: MiraVoiceLine["from"], text: string) {
      const line = { id: state.lines.length, from, text };
      set({ lines: [...state.lines, line], heard: "", said: null });
    },
    say(said: number | null) {
      if (said !== state.said) set({ said, beat: said === null ? state.beat : state.beat + 1 });
    },
  };
}

export type MiraVoiceTranscriptStore = ReturnType<typeof createMiraVoiceTranscript>;

/** The answer in three parts: spoken, being spoken, still to come. */
export function splitSpokenText(text: string, said: number | null): [string, string, string] {
  if (said === null) return [text, "", ""];
  const start = Math.max(0, Math.min(said, text.length));
  const word = /^\s*\S+/.exec(text.slice(start))?.[0] ?? "";
  return [text.slice(0, start), word, text.slice(start + word.length)];
}
