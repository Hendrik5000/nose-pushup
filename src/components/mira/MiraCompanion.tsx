import {
  readAccountPreference,
  saveAccountPreference,
  subscribeAccountPreference,
} from "@/lib/account-preferences-sync";
import { isMiraMascotId } from "@/lib/mira-mascot";
import { MiraModes } from "./MiraModes";
import { useEffect, useState, type ReactNode } from "react";
import { MiraMascot } from "./MiraMascot";
import {
  DEFAULT_MIRA_MASCOT,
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
        const saved = readAccountPreference(userId, "mira-mascot");
        const mascot = isMiraMascotId(saved)
          ? saved
          : readMiraMascotChoice(window.localStorage, key);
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
    const stop = subscribeAccountPreference(userId, "mira-mascot", refresh);
    return () => {
      stop();
      window.removeEventListener("alo-mira-pet-preference", onChanged);
      window.removeEventListener("storage", onStorage);
    };
  }, [key, userId]);

  const choose = (mascot: MiraMascotId) => {
    if (!key || !ownState) return;
    try {
      saveMiraMascotChoice(window.localStorage, key, mascot);
      saveAccountPreference(userId, "mira-mascot", mascot);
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

export type MiraPetPreference = ReturnType<typeof useMiraMascotPreference>;

export function MiraPetNameEditor({ preference }: { preference: MiraPetPreference }) {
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
