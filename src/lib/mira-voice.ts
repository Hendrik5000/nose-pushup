import { scopedStorageKey } from "../integrations/supabase/backendScope";
import { getAloOwner } from "./alo-store";
import { saveAccountPreference } from "./account-preferences-sync";

export type MiraVoiceOption = Pick<SpeechSynthesisVoice, "lang"> &
  Partial<Pick<SpeechSynthesisVoice, "name" | "voiceURI" | "localService" | "default">>;

export type MiraSpeechSettings = {
  lang: string;
  rate: number;
  pitch: number;
  volume: number;
  voice: MiraVoiceOption | null;
};

/* ---------- what is read out ---------- */

const EMOJI =
  /\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|\u200d|\ufe0f|\u20e3/gu;

/** Written short, spoken long. A device voice would spell most of these. */
const GERMAN_SHORT: ReadonlyArray<[RegExp, string]> = [
  [/\bz\.\s?B\./g, "zum Beispiel"],
  [/\bd\.\s?h\./g, "das heißt"],
  [/\bu\.\s?a\./g, "unter anderem"],
  [/\bbzw\./g, "beziehungsweise"],
  [/\bca\./g, "circa"],
  [/\bggf\./g, "gegebenenfalls"],
  [/\bevtl\./g, "eventuell"],
  [/\binkl\./g, "inklusive"],
  [/\busw\.(?=,|\s+\p{Ll})/gu, "und so weiter"],
  [/\busw\./g, "und so weiter."],
  [/(\d)\s*[x×]\s*(?=\d)/g, "$1 mal "],
  [/(\d)\s*–\s*(?=\d)/g, "$1 bis "],
  [/(\d)\s*km\/h\b/g, "$1 Kilometer pro Stunde"],
  [/(\d)\s*kcal\b/g, "$1 Kilokalorien"],
  [/(?<![\d.,])1\s*Min\b(?:\.(?=\s+\p{Ll}))?/gu, "1 Minute"],
  [/(?<![\d.,])1\s*Sek\b(?:\.(?=\s+\p{Ll}))?/gu, "1 Sekunde"],
  [/(?<![\d.,])1\s*Std\b(?:\.(?=\s+\p{Ll}))?/gu, "1 Stunde"],
  [/(\d)\s*Min\b(?:\.(?=\s+\p{Ll}))?/gu, "$1 Minuten"],
  [/(\d)\s*Sek\b(?:\.(?=\s+\p{Ll}))?/gu, "$1 Sekunden"],
  [/(\d)\s*Std\b(?:\.(?=\s+\p{Ll}))?/gu, "$1 Stunden"],
];

/**
 * What Mira says instead of what she wrote: no decoration, no emoji, short forms written out, and
 * a full stop after every heading and list item, so the voice takes a breath there.
 */
export function prepareMiraSpeechText(text: string, language: "de" | "en" = "de"): string {
  let plain = text
    .replace(/```[\s\S]*?```/g, "")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^[ \t:|-]*-{3}[ \t:|-]*$/gm, "")
    .replace(/^[ \t]*>[ \t]?/gm, "")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^[ \t]*[-*+][ \t]+(?:\[[ xX]\][ \t]+)?/gm, "")
    .replace(/^[ \t]*\d+\.[ \t]+/gm, "")
    .replace(/^[ \t]*\|[ \t]*|[ \t]*\|[ \t]*$/gm, "")
    .replace(/[ \t]+\|[ \t]+/g, ", ")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/_(.*?)_/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/https?:\/\/\S+/g, "Link")
    .replace(EMOJI, "")
    .replace(/[ \t]*→[ \t]*/g, ", ");
  if (language === "de")
    for (const [short, long] of GERMAN_SHORT) plain = plain.replace(short, long);
  return plain
    .replace(/[^\S\n]+/g, " ")
    .replace(/^ | $/gm, "")
    .replace(/([^\s.!?:;,…])(["“”)]?)(?=\n(?!\p{Ll})|$)/gu, "$1$2.")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export type MiraSpeechPiece = {
  text: string;
  /** Where it begins in the whole text. */ at: number;
};

/** Longer than this, some browsers go silent in the middle of a sentence. */
const MAX_PIECE = 180;
/** A full stop after these belongs to a date or a short form, not to the end of a sentence. */
const NO_END = /(?:^|[\s(])(?:\d{1,2}|\p{L}|Dr|Nr|Prof|St|Str|Mio|Mrd|vgl|etc)\.$/u;

/** Breath by breath: whole sentences, a new piece at every line, never cut inside a word. */
export function splitMiraSpeech(text: string): MiraSpeechPiece[] {
  const pieces: MiraSpeechPiece[] = [];
  const add = (from: number, to: number) => {
    const raw = text.slice(from, to);
    const said = raw.trim();
    if (/[\p{L}\p{N}]/u.test(said))
      pieces.push({ text: said, at: from + raw.length - raw.trimStart().length });
  };
  /** The last place before the limit where a voice may pause; only then a plain space. */
  const cut = (from: number, to: number) => {
    let start = from;
    while (to - start > MAX_PIECE) {
      const part = text.slice(start, start + MAX_PIECE);
      const pause = Math.max(
        part.lastIndexOf(", "),
        part.lastIndexOf("; "),
        part.lastIndexOf(": "),
      );
      const space = part.lastIndexOf(" ");
      const at = pause > MAX_PIECE / 3 ? pause + 1 : space > 0 ? space : MAX_PIECE;
      add(start, start + at);
      start += at;
    }
    add(start, to);
  };
  let start = 0;
  let end = 0;
  const flush = (to: number) => {
    if (to > start) cut(start, to);
    start = to;
  };
  for (const match of text.matchAll(/[.!?…]+["“”)]*(?=\s|$)|\n+/g)) {
    const to = match.index + match[0].length;
    const line = match[0].startsWith("\n");
    if (!line && NO_END.test(text.slice(Math.max(0, to - 8), to))) continue;
    // Short sentences stay together, so the voice does not stop after each of them.
    if (to - start > MAX_PIECE && end > start) flush(end);
    end = to;
    if (line) flush(to);
  }
  if (text.length - start > MAX_PIECE && end > start) flush(end);
  flush(text.length);
  return pieces;
}

/* ---------- how it sounds ---------- */

export const MIRA_TEMPOS = [
  { value: "calm", label: "Ruhig", rate: 0.85 },
  { value: "normal", label: "Normal", rate: 0.96 },
  { value: "brisk", label: "Zügig", rate: 1.15 },
] as const;
export type MiraTempo = (typeof MIRA_TEMPOS)[number]["value"];
/** `voice` is the address of a voice on this device; empty means Alo picks the best one. */
export type MiraVoiceChoice = { voice: string; tempo: MiraTempo };

/** Told to the window when another voice or tempo was chosen. */
export const MIRA_VOICE_EVENT = "alo-mira-voice-changed";
const DEFAULT_CHOICE: MiraVoiceChoice = { voice: "", tempo: "normal" };
const choiceKey = (userId: string) => scopedStorageKey("alo-mira-voice", userId);

export function readMiraVoiceChoice(userId: string | null | undefined): MiraVoiceChoice {
  if (!userId || typeof window === "undefined" || getAloOwner() !== userId) return DEFAULT_CHOICE;
  try {
    const saved = JSON.parse(localStorage.getItem(choiceKey(userId)) ?? "null") as {
      voice?: unknown;
      tempo?: unknown;
    } | null;
    const tempo = MIRA_TEMPOS.find(({ value }) => value === saved?.tempo)?.value;
    return {
      voice: typeof saved?.voice === "string" ? saved.voice : "",
      tempo: tempo ?? DEFAULT_CHOICE.tempo,
    };
  } catch {
    return DEFAULT_CHOICE;
  }
}

export function saveMiraVoiceChoice(userId: string, choice: MiraVoiceChoice): boolean {
  if (getAloOwner() !== userId) return false;
  try {
    const previous = readMiraVoiceChoice(userId);
    localStorage.setItem(choiceKey(userId), JSON.stringify(choice));
    if (
      previous.tempo !== choice.tempo &&
      !saveAccountPreference(userId, "mira-tempo", choice.tempo)
    )
      return false;
    window.dispatchEvent(new Event(MIRA_VOICE_EVENT));
    return true;
  } catch {
    return false;
  }
}

const describe = ({ name = "", voiceURI = "" }: MiraVoiceOption) => `${name} ${voiceURI}`;
const NATURAL = /natural|neural|premium|enhanced|erweitert|siri/i;
/** Voices that sound like a machine on purpose or by age. */
const ROBOTIC =
  /espeak|eloquence|^(?:eddy|flo|grandma|grandpa|oma|opa|reed|rocko|sandy|shelley)\b/i;

/** Sends the words to the maker of the browser. Taken unasked only if the device has no voice. */
export const isOnlineVoice = (voice: MiraVoiceOption) => voice.localService === false;

function voiceRank(voice: MiraVoiceOption, lang: string): number {
  const about = describe(voice);
  return (
    (isOnlineVoice(voice) ? -100 : 0) +
    (NATURAL.test(about) ? 10 : 0) +
    (ROBOTIC.test(about) ? -20 : 0) +
    (/compact/i.test(about) ? -2 : 0) +
    (/google/i.test(about) ? 4 : 0) +
    (voice.lang.replace("_", "-").toLowerCase() === lang.toLowerCase() ? 3 : 0) +
    (voice.default ? 1 : 0)
  );
}

/** All voices for this language, the best one first. */
export function miraVoicesFor<Voice extends MiraVoiceOption>(
  voices: readonly Voice[],
  language: "de" | "en" = "de",
): Voice[] {
  const lang = language === "en" ? "en-US" : "de-DE";
  return voices
    .filter((voice) => voice.lang.toLowerCase().split(/[-_]/)[0] === language)
    .map((voice, index) => ({ voice, index, rank: voiceRank(voice, lang) }))
    .sort((a, b) => b.rank - a.rank || a.index - b.index)
    .map(({ voice }) => voice);
}

/** "Microsoft Katja Online (Natural) - German (Germany)" is simply "Katja". */
export function miraVoiceName(voice: MiraVoiceOption): string {
  const name = (voice.name ?? "")
    .replace(/^Microsoft\s+/i, "")
    .replace(/\s+-\s+.*$/, "")
    .replace(/\s+(?:Online|Desktop)\b/gi, "")
    .replace(/\s*\(.*\)/, "")
    .trim();
  return name || "Stimme";
}
export const isNaturalVoice = (voice: MiraVoiceOption) => NATURAL.test(describe(voice));

/** The chosen voice if it speaks the language of the reply, otherwise the best one there is. */
export function getMiraSpeechSettings(
  voices: readonly MiraVoiceOption[],
  language: "de" | "en" = "de",
  choice: MiraVoiceChoice = DEFAULT_CHOICE,
): MiraSpeechSettings {
  const fitting = miraVoicesFor(voices, language);
  const chosen = choice.voice && fitting.find(({ voiceURI }) => voiceURI === choice.voice);
  return {
    lang: language === "en" ? "en-US" : "de-DE",
    rate: MIRA_TEMPOS.find(({ value }) => value === choice.tempo)?.rate ?? 0.96,
    // Any other pitch makes good voices sound tinny.
    pitch: 1,
    volume: 1,
    voice: chosen || fitting[0] || null,
  };
}

/* ---------- speaking ---------- */

type Utterance = Omit<MiraSpeechSettings, "voice"> & {
  voice: MiraVoiceOption | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event?: { error?: string }) => void) | null;
  onboundary?: ((event: { name?: string; charIndex: number }) => void) | null;
};

/**
 * Reads a prepared text piece by piece. Returns how to stop it; after that nothing is reported any
 * more. Throws only when the very first piece cannot be started.
 */
export function speakMiraText<Said extends Utterance>({
  text,
  settings,
  createUtterance,
  synthesis,
  onStart,
  onWord,
  onEnd,
}: {
  text: string;
  settings: MiraSpeechSettings;
  createUtterance: (text: string) => Said;
  synthesis: { speak: (utterance: Said) => void; cancel: () => void; resume?: () => void };
  onStart?: () => void;
  /** Where the voice is, in the whole text. Not every voice tells. */
  onWord?: (charIndex: number) => void;
  onEnd: (failed: boolean) => void;
}): () => void {
  const pieces = splitMiraSpeech(text);
  let current: Said | null = null;
  const end = (failed: boolean) => {
    current = null;
    onEnd(failed);
  };
  const say = (index: number) => {
    const piece = pieces[index];
    if (!piece) return end(false);
    const utterance = createUtterance(piece.text);
    Object.assign(utterance, settings);
    current = utterance;
    utterance.onstart = () => {
      if (current === utterance && index === 0) onStart?.();
    };
    utterance.onboundary = (event) => {
      if (current === utterance && (!event.name || event.name === "word"))
        onWord?.(piece.at + event.charIndex);
    };
    utterance.onend = () => {
      if (current !== utterance) return;
      try {
        say(index + 1);
      } catch {
        end(true);
      }
    };
    utterance.onerror = () => {
      if (current === utterance) end(true);
    };
    synthesis.resume?.();
    synthesis.speak(utterance);
  };
  say(0);
  return () => {
    current = null;
    try {
      synthesis.cancel();
    } catch {
      /* Speech cancellation is best-effort in browser implementations. */
    }
  };
}
