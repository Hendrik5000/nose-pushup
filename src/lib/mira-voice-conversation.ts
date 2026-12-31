import {
  getMiraSpeechSettings,
  prepareMiraSpeechText,
  speakMiraText,
  type MiraVoiceChoice,
  type MiraVoiceOption,
} from "@/lib/mira-voice";

type VoiceInputPhase = "idle" | "connecting" | "listening";
type VoiceOutputPhase = "thinking" | "preparing" | "speaking";
export type MiraVoiceConversationPhase = VoiceInputPhase | VoiceOutputPhase | "error";

type RecognitionAlternativeLike = { transcript?: string };
type RecognitionResultLike = {
  isFinal?: boolean;
  0?: RecognitionAlternativeLike;
};
type RecognitionResultsLike = {
  length: number;
  [index: number]: RecognitionResultLike;
};
type RecognitionErrorLike = { error?: string };

export type MiraSpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort?: () => void;
  onstart: (() => void) | null;
  onresult: ((event: { resultIndex: number; results: RecognitionResultsLike }) => void) | null;
  onerror: ((event?: RecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
};

export type MiraSpeechUtteranceLike = {
  lang: string;
  rate: number;
  pitch: number;
  volume: number;
  voice: MiraVoiceOption | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event?: { error?: string }) => void) | null;
  /** Reported word by word, but not by every voice. */
  onboundary?: ((event: { name?: string; charIndex: number }) => void) | null;
};

export type MiraSpeechSynthesisLike = {
  getVoices: () => readonly MiraVoiceOption[];
  speak: (utterance: MiraSpeechUtteranceLike) => void;
  cancel: () => void;
  resume?: () => void;
};

export type MiraVoiceConversationControllerOptions = {
  language?: "de" | "en";
  /** The voice and tempo to speak with, asked before every answer. */
  voiceChoice?: () => MiraVoiceChoice;
  /** A ready, local voice may take over. Returning null uses the existing device voice. */
  localSpeech?: (
    text: string,
    rate: number,
    callbacks: { onStart: () => void; onEnd: (failed: boolean) => void; onFallback: () => void },
  ) => (() => void) | null;
  createRecognition: () => MiraSpeechRecognitionLike | null;
  speechSynthesis: MiraSpeechSynthesisLike | null;
  createUtterance: (text: string) => MiraSpeechUtteranceLike;
  sendTranscript: (transcript: string) => Promise<string | null>;
  onPhaseChange?: (phase: MiraVoiceConversationPhase) => void;
  onTranscriptChange?: (transcript: string) => void;
  onErrorChange?: (error: string | null) => void;
  /** A finished sentence of the conversation: what is sent, and what Mira reads out. */
  onLine?: (from: "you" | "mira", text: string) => void;
  /** Where Mira's voice is in her answer; null as soon as she is silent. */
  onSpokenTo?: (charIndex: number | null) => void;
};

const RECOGNITION_RESTART_MS = 250;
const END_OF_UTTERANCE_MS = 550;
const BROWSER_START_TIMEOUT_MS = 10_000;
const INTERRUPTION_COMMANDS = new Set(["halt", "nein", "stopp", "stop", "warte", "moment"]);

function normalizeSpeech(value: string): string {
  return value
    .toLocaleLowerCase("de-DE")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** True for a recognized phrase that is probably a contiguous fragment of Mira's current audio. */
export function isLikelyMiraSpeechEcho(candidate: string, spokenText: string): boolean {
  const candidateWords = normalizeSpeech(candidate).split(" ").filter(Boolean);
  const spokenWords = normalizeSpeech(spokenText).split(" ").filter(Boolean);
  if (!candidateWords.length || !spokenWords.length) return false;
  if (candidateWords.length === 1 && INTERRUPTION_COMMANDS.has(candidateWords[0])) return false;
  if (candidateWords.length === 1) {
    return candidateWords[0].length >= 5 && spokenWords.includes(candidateWords[0]);
  }
  if (candidateWords.length > spokenWords.length) return false;
  return spokenWords.some((_, start) =>
    candidateWords.every((word, offset) => spokenWords[start + offset] === word),
  );
}

function joinTranscript(parts: readonly string[]): string {
  return parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export class MiraVoiceConversationController {
  private active = false;
  private session = 0;
  private phase: MiraVoiceConversationPhase = "idle";
  private recognition: MiraSpeechRecognitionLike | null = null;
  /** Silences the answer being read out; null while Mira says nothing. */
  private stopSpeaking: (() => void) | null = null;
  private spokenText = "";
  private pendingFinals: string[] = [];
  private restartTimer: ReturnType<typeof setTimeout> | null = null;
  private recognitionReady = false;
  private recognitionStartTimer: ReturnType<typeof setTimeout> | null = null;
  private speechStartTimer: ReturnType<typeof setTimeout> | null = null;
  private finalTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly options: MiraVoiceConversationControllerOptions) {}

  start(): void {
    if (this.active) return;
    this.session += 1;
    const session = this.session;
    this.active = true;
    this.pendingFinals = [];
    this.clearTimers();
    this.options.onTranscriptChange?.("");
    this.options.onErrorChange?.(null);

    if (!this.options.speechSynthesis) {
      this.fail(
        "Sprachausgabe wird von diesem Browser nicht unterstützt. Nutze bitte den Textchat.",
      );
      return;
    }

    this.setPhase("connecting");
    this.startRecognition(session);
  }

  /** Stop is synchronous from the UI's perspective; stale browser events lose ownership immediately. */
  stop(): void {
    this.stopInternal(false);
  }

  dispose(): void {
    this.stopInternal(true);
  }

  private stopInternal(silent: boolean): void {
    this.active = false;
    this.session += 1;
    this.clearTimers();
    this.pendingFinals = [];
    this.stopRecognition();
    this.cancelSpeech();
    this.spokenText = "";
    if (silent) this.phase = "idle";
    else {
      this.options.onErrorChange?.(null);
      this.setPhase("idle");
    }
  }

  /** Stop the current answer but keep the explicitly started session listening for an interruption. */
  interruptSpeech(): void {
    if (!this.active || (this.phase !== "speaking" && this.phase !== "preparing")) return;
    this.cancelSpeech();
    this.setPhase(this.recognitionReady ? "listening" : "connecting");
    if (!this.recognition) this.startRecognition(this.session);
  }

  private setPhase(phase: MiraVoiceConversationPhase): void {
    this.phase = phase;
    this.options.onPhaseChange?.(phase);
  }

  private isCurrentSession(session: number): boolean {
    return this.active && this.session === session;
  }

  private startRecognition(session: number): void {
    if (!this.isCurrentSession(session) || this.recognition) return;
    let recognition: MiraSpeechRecognitionLike | null;
    try {
      recognition = this.options.createRecognition();
    } catch {
      this.fail(
        "Das Mikrofon konnte nicht gestartet werden. Prüfe die Browser-Berechtigung und versuche es erneut.",
      );
      return;
    }
    if (!recognition) {
      this.fail(
        "Spracherkennung wird in diesem Browser nicht unterstützt. Nutze bitte die bearbeitbare Diktierfunktion oder den Textchat.",
      );
      return;
    }

    recognition.lang = this.options.language === "en" ? "en-US" : "de-DE";
    recognition.continuous = true;
    recognition.interimResults = true;
    const processedFinals = new Set<number>();
    const interruptionCommandIndices = new Set<number>();
    this.recognition = recognition;
    this.recognitionReady = false;
    const markReady = () => {
      if (!this.isCurrentSession(session) || this.recognition !== recognition) return;
      this.recognitionReady = true;
      if (this.recognitionStartTimer !== null) clearTimeout(this.recognitionStartTimer);
      this.recognitionStartTimer = null;
      if (this.phase === "connecting") this.setPhase("listening");
    };
    recognition.onstart = markReady;
    this.recognitionStartTimer = setTimeout(() => {
      if (
        this.isCurrentSession(session) &&
        this.recognition === recognition &&
        !this.recognitionReady
      )
        this.fail(
          "Das Mikrofon antwortet nicht. Bitte prüfe die Berechtigungen und versuche es erneut.",
        );
    }, BROWSER_START_TIMEOUT_MS);

    recognition.onresult = (event) => {
      if (!this.isCurrentSession(session) || this.recognition !== recognition) return;
      markReady();
      const newFinals: string[] = [];
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const transcript = result?.[0]?.transcript?.trim() ?? "";
        if (!transcript) continue;

        if (!result.isFinal) {
          if (this.phase === "speaking") {
            if (isLikelyMiraSpeechEcho(transcript, this.spokenText)) continue;
            const normalized = normalizeSpeech(transcript);
            if (INTERRUPTION_COMMANDS.has(normalized)) {
              interruptionCommandIndices.add(index);
              this.cancelSpeech();
              this.setPhase("listening");
              this.options.onErrorChange?.(null);
            }
          }
          if (this.phase === "listening")
            this.options.onTranscriptChange?.(joinTranscript([...this.pendingFinals, transcript]));
          continue;
        }

        if (processedFinals.has(index)) continue;
        processedFinals.add(index);
        const isInterruptionCommand = INTERRUPTION_COMMANDS.has(normalizeSpeech(transcript));
        if (this.phase === "speaking") {
          if (isLikelyMiraSpeechEcho(transcript, this.spokenText)) continue;
          this.cancelSpeech();
          this.setPhase("listening");
          if (isInterruptionCommand) {
            this.options.onTranscriptChange?.(joinTranscript(this.pendingFinals));
            continue;
          }
        }
        if (isInterruptionCommand && interruptionCommandIndices.has(index)) {
          interruptionCommandIndices.delete(index);
          this.options.onTranscriptChange?.(joinTranscript(this.pendingFinals));
          continue;
        }
        interruptionCommandIndices.delete(index);
        if (this.phase !== "listening") continue;
        newFinals.push(transcript);
      }

      if (newFinals.length) {
        this.pendingFinals.push(...newFinals);
        this.options.onTranscriptChange?.(joinTranscript(this.pendingFinals));
        this.scheduleFinalize(session);
        this.options.onErrorChange?.(null);
      }
    };

    recognition.onerror = (event) => {
      if (!this.isCurrentSession(session) || this.recognition !== recognition) return;
      const code = event?.error;
      if (code === "no-speech") {
        this.options.onErrorChange?.("Keine Sprache erkannt – ich höre weiter zu.");
        return;
      }
      if (code === "aborted") return;
      const message =
        code === "not-allowed" || code === "service-not-allowed"
          ? "Mikrofonzugriff wurde nicht erlaubt. Prüfe die Browser-Berechtigung und starte das Gespräch erneut."
          : code === "audio-capture"
            ? "Kein verwendbares Mikrofon gefunden. Prüfe dein Gerät und starte das Gespräch erneut."
            : "Die Spracherkennung ist fehlgeschlagen. Nutze bitte die Diktierfunktion oder den Textchat.";
      this.fail(message);
    };

    recognition.onend = () => {
      if (!this.isCurrentSession(session) || this.recognition !== recognition) return;
      const wasReady = this.recognitionReady;
      this.recognition = null;
      this.recognitionReady = false;
      if (this.recognitionStartTimer !== null) clearTimeout(this.recognitionStartTimer);
      this.recognitionStartTimer = null;
      if (!wasReady && this.phase === "connecting") {
        this.fail("Das Mikrofon wurde nicht gestartet. Bitte versuche es erneut.");
        return;
      }
      if (this.pendingFinals.length && this.phase === "listening") {
        this.finalizeTurn(session);
        return;
      }
      if (this.phase === "listening") this.setPhase("connecting");
      if (this.phase === "connecting" || this.phase === "speaking" || this.phase === "preparing")
        this.scheduleRecognitionRestart(session);
    };

    try {
      recognition.start();
    } catch {
      if (this.recognition === recognition) this.recognition = null;
      this.fail(
        "Das Mikrofon konnte nicht gestartet werden. Prüfe die Berechtigung und versuche es erneut.",
      );
    }
  }

  private scheduleRecognitionRestart(session: number): void {
    if (this.restartTimer !== null) clearTimeout(this.restartTimer);
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      if (
        !this.isCurrentSession(session) ||
        (this.phase !== "connecting" && this.phase !== "speaking" && this.phase !== "preparing")
      )
        return;
      this.startRecognition(session);
    }, RECOGNITION_RESTART_MS);
  }

  private scheduleFinalize(session: number): void {
    if (this.finalTimer !== null) clearTimeout(this.finalTimer);
    this.finalTimer = setTimeout(() => {
      this.finalTimer = null;
      this.finalizeTurn(session);
    }, END_OF_UTTERANCE_MS);
  }

  private finalizeTurn(session: number): void {
    if (!this.isCurrentSession(session) || this.phase !== "listening" || !this.pendingFinals.length)
      return;
    if (this.finalTimer !== null) clearTimeout(this.finalTimer);
    this.finalTimer = null;
    if (this.restartTimer !== null) clearTimeout(this.restartTimer);
    this.restartTimer = null;

    const transcript = joinTranscript(this.pendingFinals);
    this.pendingFinals = [];
    if (!transcript) return;
    this.options.onTranscriptChange?.(transcript);
    this.options.onLine?.("you", transcript);
    this.stopRecognition();
    this.setPhase("thinking");

    void Promise.resolve()
      .then(() =>
        this.isCurrentSession(session) && this.phase === "thinking"
          ? this.options.sendTranscript(transcript)
          : null,
      )
      .then((reply) => {
        if (!this.isCurrentSession(session) || this.phase !== "thinking") return;
        if (!reply?.trim()) {
          this.fail(
            "Mira konnte keine Antwort erstellen. Prüfe den Anbieter oder nutze den Textchat.",
          );
          return;
        }
        this.speak(reply, session);
      })
      .catch(() => {
        if (this.isCurrentSession(session))
          this.fail(
            "Miras Antwort konnte nicht vorgelesen werden. Prüfe den Anbieter oder nutze den Textchat.",
          );
      });
  }

  private speak(reply: string, session: number): void {
    const synthesis = this.options.speechSynthesis;
    const text = prepareMiraSpeechText(reply, this.options.language);
    if (!text) {
      this.fail("Miras Antwort enthält keinen vorlesbaren Text. Nutze bitte den Textchat.");
      return;
    }

    this.spokenText = text;
    this.options.onLine?.("mira", text);
    this.setPhase("preparing");
    /** Belongs to this answer alone; an answer that was interrupted has nothing to say any more. */
    let mine = true;
    const speaking = () => mine && this.isCurrentSession(session);
    const clearSpeechStart = () => {
      if (this.speechStartTimer !== null) clearTimeout(this.speechStartTimer);
      this.speechStartTimer = null;
    };
    const waitForSpeech = () => {
      clearSpeechStart();
      this.speechStartTimer = setTimeout(() => {
        if (speaking()) this.fail("Die Sprachausgabe startet nicht. Bitte prüfe die Audioausgabe.");
      }, BROWSER_START_TIMEOUT_MS);
    };
    waitForSpeech();
    const finish = (failed: boolean) => {
      if (!speaking()) return;
      clearSpeechStart();
      mine = false;
      this.stopSpeaking = null;
      this.spokenText = "";
      this.options.onSpokenTo?.(null);
      this.options.onErrorChange?.(
        failed ? "Die Sprachausgabe wurde unterbrochen; ich höre weiter zu." : null,
      );
      this.setPhase(this.recognitionReady ? "listening" : "connecting");
      if (!this.recognition) this.startRecognition(session);
    };
    let silence = () => {};
    this.stopSpeaking = () => {
      mine = false;
      silence();
    };

    const settings = getMiraSpeechSettings(
      synthesis?.getVoices() ?? [],
      this.options.language,
      this.options.voiceChoice?.(),
    );
    const started = () => {
      if (!speaking()) return;
      clearSpeechStart();
      this.setPhase("speaking");
    };
    let usedSystem = false;
    const playSystemVoice = () => {
      if (!speaking() || usedSystem) return;
      usedSystem = true;
      if (!synthesis) {
        this.fail("Keine passende Sprachausgabe verfügbar. Nutze bitte den Textchat.");
        return;
      }
      waitForSpeech();
      try {
        silence = speakMiraText({
          text,
          settings,
          createUtterance: this.options.createUtterance,
          synthesis,
          onStart: started,
          onWord: (charIndex) => {
            if (speaking()) this.options.onSpokenTo?.(charIndex);
          },
          onEnd: finish,
        });
      } catch {
        finish(true);
      }
    };
    try {
      const local = this.options.localSpeech?.(text, settings.rate, {
        onStart: () => {
          if (!usedSystem) started();
        },
        onEnd: (failed) => {
          if (!usedSystem) finish(failed);
        },
        onFallback: playSystemVoice,
      });
      if (local) silence = local;
      else playSystemVoice();
      if (!this.recognition) this.startRecognition(session);
    } catch {
      finish(true);
    }
  }

  private stopRecognition(): void {
    const recognition = this.recognition;
    this.recognition = null;
    this.recognitionReady = false;
    if (this.recognitionStartTimer !== null) clearTimeout(this.recognitionStartTimer);
    this.recognitionStartTimer = null;
    if (!recognition) return;
    recognition.onstart = null;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    try {
      if (recognition.abort) recognition.abort();
      else recognition.stop();
    } catch {
      /* A browser may already have ended the recognition instance. */
    }
  }

  private cancelSpeech(): void {
    const silence = this.stopSpeaking;
    this.stopSpeaking = null;
    if (this.speechStartTimer !== null) clearTimeout(this.speechStartTimer);
    this.speechStartTimer = null;
    if (!silence) return;
    this.spokenText = "";
    this.options.onSpokenTo?.(null);
    silence();
  }

  private clearTimers(): void {
    if (this.restartTimer !== null) clearTimeout(this.restartTimer);
    if (this.finalTimer !== null) clearTimeout(this.finalTimer);
    this.restartTimer = null;
    this.finalTimer = null;
  }

  private fail(message: string): void {
    this.active = false;
    this.session += 1;
    this.clearTimers();
    this.pendingFinals = [];
    this.stopRecognition();
    this.cancelSpeech();
    this.spokenText = "";
    this.setPhase("error");
    this.options.onErrorChange?.(message);
  }
}

type BrowserRecognitionFactory = () => MiraSpeechRecognitionLike | null;

export function createBrowserSpeechRecognitionFactory(): BrowserRecognitionFactory | null {
  if (typeof window === "undefined") return null;
  const browser = window as unknown as {
    SpeechRecognition?: new () => MiraSpeechRecognitionLike;
    webkitSpeechRecognition?: new () => MiraSpeechRecognitionLike;
  };
  const Constructor = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  return Constructor ? () => new Constructor() : null;
}
