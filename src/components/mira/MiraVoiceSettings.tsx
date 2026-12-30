import { useEffect, useRef, useState } from "react";
import { Square, Volume2 } from "lucide-react";
import type { MiraSpeechUtteranceLike } from "@/lib/mira-voice-conversation";
import { splitSpokenText } from "@/lib/mira-voice-transcript";
import { readMiraReplyPreferences } from "@/lib/mira-reply-preference-storage";
import {
  getMiraSpeechSettings,
  isNaturalVoice,
  isOnlineVoice,
  MIRA_TEMPOS,
  MIRA_VOICE_EVENT,
  miraVoiceName,
  miraVoicesFor,
  readMiraVoiceChoice,
  saveMiraVoiceChoice,
  speakMiraText,
  type MiraVoiceChoice,
} from "@/lib/mira-voice";
import { deviceSpeech, useDeviceVoices } from "@/lib/use-device-voices";
import "./mira-voice-settings.css";

const SAMPLE = {
  de: "Hallo, ich bin Mira. Morgen um neun Uhr passt dein Lauf am besten. Soll ich ihn eintragen?",
  en: "Hi, I am Mira. Tomorrow at nine is the best time for your run. Shall I add it?",
};
/** Which of the device's voices Mira speaks with, how fast, and how that sounds. */
export function MiraVoiceSettings({ userId }: { userId: string }) {
  const voices = useDeviceVoices();
  const [choice, setChoice] = useState<MiraVoiceChoice>(() => readMiraVoiceChoice(userId));
  const [said, setSaid] = useState<number | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [problem, setProblem] = useState("");
  const silence = useRef<(() => void) | null>(null);
  const language = readMiraReplyPreferences(userId).language;
  const fitting = miraVoicesFor(voices, language);
  const chosen = fitting.find(({ voiceURI }) => voiceURI === choice.voice);
  const used = chosen ?? fitting[0];

  const stop = () => {
    silence.current?.();
    silence.current = null;
    setSpeaking(false);
    setSaid(null);
  };
  useEffect(() => () => silence.current?.(), []);
  useEffect(() => {
    const refresh = () => setChoice(readMiraVoiceChoice(userId));
    refresh();
    window.addEventListener(MIRA_VOICE_EVENT, refresh);
    return () => window.removeEventListener(MIRA_VOICE_EVENT, refresh);
  }, [userId]);

  const change = (next: Partial<MiraVoiceChoice>) => {
    stop();
    const wanted = { ...choice, ...next };
    if (!saveMiraVoiceChoice(userId, wanted)) {
      setProblem("Deine Auswahl konnte auf diesem Gerät nicht gespeichert werden.");
      return;
    }
    setProblem("");
    setChoice(wanted);
  };
  const listen = () => {
    const device = deviceSpeech();
    if (!device) return;
    stop();
    device.cancel();
    setProblem("");
    setSpeaking(true);
    const end = (failed: boolean) => {
      silence.current = null;
      setSpeaking(false);
      setSaid(null);
      if (failed) setProblem("Diese Stimme konnte gerade nicht sprechen. Wähle bitte eine andere.");
    };
    try {
      silence.current = speakMiraText({
        text: SAMPLE[language],
        settings: getMiraSpeechSettings(voices, language, choice),
        createUtterance: (text) =>
          new SpeechSynthesisUtterance(text) as unknown as MiraSpeechUtteranceLike,
        synthesis: {
          speak: (part) => device.speak(part as unknown as SpeechSynthesisUtterance),
          cancel: () => device.cancel(),
        },
        onWord: setSaid,
        onEnd: end,
      });
    } catch {
      end(true);
    }
  };

  if (!deviceSpeech())
    return (
      <section className="mira-voice-settings" aria-label="Miras Stimme">
        <p>Dieser Browser kann nicht vorlesen.</p>
      </section>
    );

  const names = new Map<string, number>();
  const options = fitting.map((voice) => {
    const name = miraVoiceName(voice);
    const count = (names.get(name) ?? 0) + 1;
    names.set(name, count);
    const about = [isNaturalVoice(voice) && "natürlich", isOnlineVoice(voice) && "über Internet"];
    return {
      value: voice.voiceURI,
      label: [count > 1 ? `${name} ${count}` : name, ...about.filter(Boolean)].join(" · "),
    };
  });
  const [before, word, after] = splitSpokenText(SAMPLE[language], said);

  return (
    <section className="mira-voice-settings" aria-label="Miras Stimme">
      <p className="mira-voice-sample" lang={language}>
        {said === null ? (
          SAMPLE[language]
        ) : (
          <>
            {before}
            <mark>{word}</mark>
            <span>{after}</span>
          </>
        )}
      </p>
      <button type="button" className="mira-voice-listen" onClick={speaking ? stop : listen}>
        {speaking ? <Square aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
        {speaking ? "Stopp" : "Anhören"}
      </button>
      {options.length > 0 && (
        <label>
          <span>Stimme</span>
          <select
            value={chosen?.voiceURI ?? ""}
            onChange={(event) => change({ voice: event.target.value })}
          >
            <option value="">Automatisch · {miraVoiceName(fitting[0])}</option>
            {options.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      <fieldset>
        <legend>Tempo</legend>
        <div>
          {MIRA_TEMPOS.map(({ value, label }) => (
            <label key={value}>
              <input
                type="radio"
                name={`mira-tempo-${userId}`}
                checked={choice.tempo === value}
                onChange={() => change({ tempo: value })}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p>
        {!used
          ? "Dein Gerät nennt noch keine passende Stimme. Mira nutzt seine Standardstimme."
          : isOnlineVoice(used)
            ? "Diese Stimme spricht über das Internet: Der vorgelesene Text geht an den Hersteller deines Browsers."
            : "Diese Stimme gehört zu deinem Gerät. Weitere, natürlichere Stimmen lädst du in den Einstellungen deines Geräts unter „Bedienungshilfen“ oder „Sprachausgabe“."}
      </p>
      {problem && <p role="alert">{problem}</p>}
    </section>
  );
}
