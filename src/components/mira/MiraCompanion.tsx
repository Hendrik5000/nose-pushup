import { useEffect, useState, type ReactNode } from "react";
import { MiraMascot } from "./MiraMascot";
import {
  DEFAULT_MIRA_MASCOT,
  MIRA_MASCOTS,
  MIRA_MASCOT_EMOTIONS,
  miraMascotStorageKey,
  readMiraMascotChoice,
  saveMiraMascotChoice,
  type MiraMascotEmotion,
  type MiraMascotId,
} from "@/lib/mira-mascot";

type PreferenceState = {
  key: string;
  mascot: MiraMascotId;
  error: string | null;
};

export function useMiraMascotPreference(userId: string) {
  const key = userId ? miraMascotStorageKey(userId) : "";
  const [state, setState] = useState<PreferenceState | null>(null);
  const ownState = state?.key === key ? state : null;
  useEffect(() => {
    if (!key) return;
    try {
      setState({ key, mascot: readMiraMascotChoice(window.localStorage, key), error: null });
    } catch {
      setState({
        key,
        mascot: DEFAULT_MIRA_MASCOT,
        error: "Maskottchen-Einstellung konnte nicht geladen werden.",
      });
    }
  }, [key]);

  const choose = (mascot: MiraMascotId) => {
    if (!key || !ownState) return;
    try {
      saveMiraMascotChoice(window.localStorage, key, mascot);
      setState({ key, mascot, error: null });
    } catch {
      setState({ ...ownState, error: "Maskottchen konnte nicht gespeichert werden." });
    }
  };

  return {
    mascot: ownState?.mascot ?? DEFAULT_MIRA_MASCOT,
    ready: Boolean(key && ownState),
    error: key ? (ownState?.error ?? null) : "Melde dich an, um ein Maskottchen zu speichern.",
    choose,
  };
}

type Preference = ReturnType<typeof useMiraMascotPreference>;

export function MiraCompanionPicker({
  preference,
  compact = false,
}: {
  preference: Preference;
  compact?: boolean;
}) {
  const selected = MIRA_MASCOTS.find((mascot) => mascot.id === preference.mascot)!;
  return (
    <details className="alo-mira-companion-picker" data-compact={compact || undefined}>
      <summary>
        <MiraMascot variant={preference.mascot} size={compact ? "small" : "welcome"} />
        <span>
          Maskottchen ändern <span className="alo-mira-companion-name">· {selected.label}</span>
        </span>
      </summary>
      <MiraCompanionPanel preference={preference} />
    </details>
  );
}

export function MiraCompanionPanel({ preference, id }: { preference: Preference; id?: string }) {
  const [previewEmotion, setPreviewEmotion] = useState<MiraMascotEmotion>("idle");
  return (
    <div className="alo-mira-companion-panel" id={id}>
      <p>Wähle dein Maskottchen.</p>
      <div className="alo-mira-companion-options" role="group" aria-label="Maskottchen auswählen">
        {MIRA_MASCOTS.map((mascot) => (
          <button
            key={mascot.id}
            type="button"
            disabled={!preference.ready}
            aria-pressed={preference.mascot === mascot.id}
            aria-label={mascot.label}
            onClick={() => preference.choose(mascot.id)}
          >
            <MiraMascot variant={mascot.id} emotion={previewEmotion} size="choice" />
            <span>{mascot.label}</span>
          </button>
        ))}
      </div>
      <p>Emotionen ausprobieren</p>
      <div className="alo-mira-emotion-options" role="group" aria-label="Emotion für Vorschau">
        {MIRA_MASCOT_EMOTIONS.map((emotion) => (
          <button
            key={emotion.id}
            type="button"
            aria-pressed={previewEmotion === emotion.id}
            onClick={() => setPreviewEmotion(emotion.id)}
          >
            {emotion.label}
          </button>
        ))}
      </div>
      <p className="alo-mira-companion-footnote">
        Die Auswahl wird auf diesem Gerät für dein Alo-Konto gespeichert. Emotionen entstehen aus
        Miras Chat-Zustand, nicht aus einer Analyse deiner Gefühle.
      </p>
      {!preference.ready && !preference.error && <p role="status">Die Auswahl wird geladen.</p>}
      {preference.error && <p role="alert">{preference.error}</p>}
    </div>
  );
}

const STATUS_LABELS: Record<MiraMascotEmotion, string> = {
  idle: "Mira ist bereit",
  thinking: "Mira arbeitet",
  happy: "Antwort bereit",
  sad: "Es ist ein Problem aufgetreten",
};

/** Centered companion in the chat header; tapping opens the inline selector. */
export function MiraCompanionHeader({
  mascot,
  emotion,
  open,
  onToggle,
  controls,
}: {
  mascot: MiraMascotId;
  emotion: MiraMascotEmotion;
  open: boolean;
  onToggle: () => void;
  controls: string;
}) {
  return (
    <button
      className="alo-mira-companion-header"
      type="button"
      aria-label="Maskottchen ändern"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
    >
      <MiraMascot variant={mascot} emotion={emotion} size="header" />
      <span className="alo-mira-companion-header-name">Mira</span>
      <span className="alo-mira-companion-header-state" role="status">
        {STATUS_LABELS[emotion]}
      </span>
    </button>
  );
}

/** One compact companion per active chat; not repeated for each stored reply. */
export function MiraCompanionStatus({
  mascot,
  emotion,
  children,
}: {
  mascot: MiraMascotId;
  emotion: MiraMascotEmotion;
  children?: ReactNode;
}) {
  return (
    <div className="alo-mira-companion-status">
      <MiraMascot variant={mascot} emotion={emotion} size="small" />
      {children || <span>{STATUS_LABELS[emotion]}</span>}
    </div>
  );
}
