import { MiraModes } from "./MiraModes";
import { useEffect, useState, type ReactNode } from "react";
import { MiraMascot } from "./MiraMascot";
import {
  DEFAULT_MIRA_MASCOT,
  MIRA_MASCOTS,
  MIRA_MASCOT_EMOTIONS,
  MIRA_PET_NAME_MAX,
  normalizeMiraPetName,
  readMiraPetName,
  saveMiraPetName,
  miraMascotStorageKey,
  readMiraMascotChoice,
  saveMiraMascotChoice,
  type MiraMascotEmotion,
  type MiraMascotId,
} from "@/lib/mira-mascot";

type PreferenceState = {
  key: string;
  mascot: MiraMascotId;
  nickname: string;
  error: string | null;
};

export function useMiraMascotPreference(userId: string) {
  const key = userId ? miraMascotStorageKey(userId) : "";
  const [state, setState] = useState<PreferenceState | null>(null);
  const [gesture, setGesture] = useState<{ key: string; mascot: MiraMascotId } | null>(null);
  useEffect(() => {
    if (!gesture) return;
    const timer = window.setTimeout(
      () => setGesture((current) => (current === gesture ? null : current)),
      850,
    );
    return () => window.clearTimeout(timer);
  }, [gesture]);

  const ownState = state?.key === key ? state : null;
  useEffect(() => {
    setGesture(null);
    if (!key) return;
    const refresh = () => {
      try {
        const mascot = readMiraMascotChoice(window.localStorage, key);
        let nickname = "";
        let error: string | null = null;
        try {
          nickname = readMiraPetName(window.localStorage, key, mascot);
        } catch {
          error = "Alo-Pet-Name konnte nicht geladen werden.";
        }
        setState({ key, mascot, nickname, error });
      } catch {
        setState({
          key,
          mascot: DEFAULT_MIRA_MASCOT,
          nickname: "",
          error: "Maskottchen-Einstellung konnte nicht geladen werden.",
        });
      }
    };
    refresh();
    const onChanged = () => refresh();
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === key || event.key.startsWith(`${key}:pet-name:`))
        refresh();
    };
    window.addEventListener("alo-mira-pet-preference", onChanged);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("alo-mira-pet-preference", onChanged);
      window.removeEventListener("storage", onStorage);
    };
  }, [key]);

  const choose = (mascot: MiraMascotId) => {
    if (!key || !ownState) return;
    try {
      saveMiraMascotChoice(window.localStorage, key, mascot);
      let nickname = "";
      let error: string | null = null;
      try {
        nickname = readMiraPetName(window.localStorage, key, mascot);
      } catch {
        error = "Alo-Pet-Name konnte nicht geladen werden.";
      }
      setGesture(null);
      setState({ key, mascot, nickname, error });
      window.dispatchEvent(new Event("alo-mira-pet-preference"));
    } catch {
      setState({ ...ownState, error: "Maskottchen konnte nicht gespeichert werden." });
    }
  };
  const rename = (name: string) => {
    if (!key || !ownState) return false;
    try {
      const nickname = saveMiraPetName(window.localStorage, key, ownState.mascot, name);
      setState({ ...ownState, nickname, error: null });
      window.dispatchEvent(new Event("alo-mira-pet-preference"));
      return true;
    } catch {
      setState({ ...ownState, error: "Alo-Pet-Name konnte nicht gespeichert werden." });
      return false;
    }
  };
  const wave = () => {
    if (key && ownState) setGesture({ key, mascot: ownState.mascot });
  };

  return {
    mascot: ownState?.mascot ?? DEFAULT_MIRA_MASCOT,
    nickname: ownState?.nickname ?? "",
    identity: key,
    waving: Boolean(
      ownState && gesture && gesture.key === key && gesture.mascot === ownState.mascot,
    ),
    ready: Boolean(key && ownState),
    error: key ? (ownState?.error ?? null) : "Melde dich an, um ein Maskottchen zu speichern.",
    choose,
    rename,
    wave,
  };
}

type Preference = ReturnType<typeof useMiraMascotPreference>;

/** Dedicated setting: no chooser or editing controls in the conversation. */
export function MiraPetSettings({ userId }: { userId: string }) {
  const preference = useMiraMascotPreference(userId);
  const selected = MIRA_MASCOTS.find((mascot) => mascot.id === preference.mascot)!;
  return (
    <div className="alo-mira-pet-settings">
      <MiraMascot variant={preference.mascot} waving={preference.waving} />
      <p className="alo-mira-pet-settings-name">{preference.nickname || selected.label}</p>
      <MiraCompanionPanel preference={preference} />
    </div>
  );
}

export function MiraCompanionPanel({ preference, id }: { preference: Preference; id?: string }) {
  const [previewEmotion, setPreviewEmotion] = useState<MiraMascotEmotion>("idle");
  return (
    <div className="alo-mira-companion-panel" id={id}>
      <p>Wähle dein Alo Pet.</p>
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
            <MiraMascot
              variant={mascot.id}
              emotion={previewEmotion}
              waving={preference.waving && preference.mascot === mascot.id}
              size="choice"
            />
            <span>{mascot.label}</span>
          </button>
        ))}
      </div>
      <MiraPetNameEditor
        key={`${preference.identity}:${preference.mascot}`}
        preference={preference}
      />
      <button
        className="alo-mira-pet-wave"
        type="button"
        onClick={preference.wave}
        disabled={!preference.ready || preference.waving}
      >
        {preference.waving ? "Winkt!" : "Winken 👋"}
      </button>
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
        Pet und Name werden nur auf diesem Gerät für dein Alo-Konto gespeichert. Emotionen entstehen
        aus Miras Chat-Zustand, nicht aus einer Analyse deiner Gefühle.
      </p>
      {!preference.ready && !preference.error && <p role="status">Die Auswahl wird geladen.</p>}
      {preference.error && <p role="alert">{preference.error}</p>}
    </div>
  );
}

function MiraPetNameEditor({ preference }: { preference: Preference }) {
  const [draft, setDraft] = useState(preference.nickname);
  const [savedName, setSavedName] = useState<string | null>(null);
  useEffect(() => {
    setDraft(preference.nickname);
  }, [preference.nickname]);
  return (
    <div className="alo-mira-pet-name">
      <label>
        Eigener Name (optional)
        <input
          aria-label="Alo Pet Name"
          value={draft}
          maxLength={MIRA_PET_NAME_MAX}
          placeholder="z. B. Lumi"
          disabled={!preference.ready}
          onChange={(event) => {
            setDraft(event.target.value);
            setSavedName(null);
          }}
        />
      </label>
      <button
        type="button"
        disabled={!preference.ready || normalizeMiraPetName(draft) === preference.nickname}
        onClick={() => setSavedName(preference.rename(draft) ? normalizeMiraPetName(draft) : null)}
      >
        Speichern
      </button>
      {savedName !== null && savedName === preference.nickname && (
        <span role="status">Name gespeichert.</span>
      )}
    </div>
  );
}

const STATUS_LABELS: Record<MiraMascotEmotion, string> = {
  idle: "Mira ist bereit",
  thinking: "Mira arbeitet",
  happy: "Antwort bereit",
  sad: "Es ist ein Problem aufgetreten",
};

/** Passive centered companion. Personalization lives exclusively in Mira settings. */
export function MiraCompanionHeader({
  mascot,
  emotion,
  nickname = "",
  waving = false,
}: {
  mascot: MiraMascotId;
  emotion: MiraMascotEmotion;
  nickname?: string;
  waving?: boolean;
}) {
  return (
    <div className="alo-mira-companion-header">
      <MiraMascot variant={mascot} emotion={emotion} waving={waving} size="header" />
      <div className="alo-mira-companion-header-name">
        <MiraModes
          active="mira"
          name={
            <>
              Mira
              {nickname ? <span className="alo-mira-companion-nickname"> · {nickname}</span> : null}
            </>
          }
        />
      </div>
      <span className="sr-only" role="status">
        {emotion === "idle" ? "" : STATUS_LABELS[emotion]}
      </span>
    </div>
  );
}

/** One compact companion per active chat; not repeated for each stored reply. */
export function MiraCompanionStatus({
  mascot,
  emotion,
  children,
  showMascot = true,
}: {
  mascot: MiraMascotId;
  emotion: MiraMascotEmotion;
  children?: ReactNode;
  showMascot?: boolean;
}) {
  if (!showMascot) return <>{children}</>;
  return (
    <div className="alo-mira-companion-status">
      <MiraMascot variant={mascot} emotion={emotion} size="small" />
      {children || <span>{STATUS_LABELS[emotion]}</span>}
    </div>
  );
}
