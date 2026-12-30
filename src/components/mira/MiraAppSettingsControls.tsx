import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  AudioLines,
  ChartNoAxesColumn,
  Clapperboard,
  KeyRound,
  MessageSquareText,
  Mic,
  PawPrint,
  Send,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { AiProviderSettings } from "@/components/AiProviderSettings";
import { MiraContextControls } from "@/components/alo/MiraContextControls";
import { MiraSentData } from "@/components/alo/MiraSentData";
import { MiraActivityLog } from "@/components/mira/MiraActivityLog";
import { MiraPetSettings, useMiraMascotPreference } from "@/components/mira/MiraCompanion";
import { MiraMascot } from "@/components/mira/MiraMascot";
import { MiraReplyPreferences } from "@/components/mira/MiraReplyPreferences";
import { MiraSpeechPrivacySettings } from "@/components/mira/MiraSpeechPrivacySettings";
import { MiraUsageSummary } from "@/components/mira/MiraUsageSummary";
import { MiraVoiceSettings } from "@/components/mira/MiraVoiceSettings";
import { SettingsPlace, settingsTone } from "@/components/settings/SettingsPieces";
import { getProviderVaultStatus, subscribeProviderMemory } from "@/lib/ai-provider-memory";
import {
  hasProviderCredential,
  isProviderReady,
  isSupportedProvider,
  loadProviders,
} from "@/lib/ai-providers";
import { ALO_EVENT, ALO_REMOTE_EVENT, getMiraGrants, subscribeAloOwner } from "@/lib/alo-store";
import { MIRA_MASCOTS } from "@/lib/mira-mascot";
import {
  readMiraReplyPreferences,
  subscribeMiraReplyPreferences,
} from "@/lib/mira-reply-preference-storage";
import { miraSettingsState, type MiraSettingsFacts } from "@/lib/mira-settings-state";
import { MIRA_USAGE_EVENT, readMiraUsage } from "@/lib/mira-usage";
import {
  getMiraSpeechSettings,
  MIRA_VOICE_EVENT,
  miraVoiceName,
  readMiraVoiceChoice,
} from "@/lib/mira-voice";
import { useDeviceVoices } from "@/lib/use-device-voices";
import "./mira-settings.css";

function readFacts(userId: string): Omit<MiraSettingsFacts, "voiceName"> {
  const providers = loadProviders(userId).filter(({ id }) => isSupportedProvider(id));
  const active = providers.filter(isProviderReady);
  const shared = getProviderVaultStatus(userId)?.shared;
  return {
    reply: readMiraReplyPreferences(userId),
    voice: readMiraVoiceChoice(userId),
    active: active.map(({ id }) => (id === "google" ? "Google Gemini" : "OpenRouter")),
    waiting: providers.filter(hasProviderCredential).length - active.length,
    shared: shared?.available ? { remaining: shared.remaining, limit: shared.limit } : null,
    grants: getMiraGrants(userId),
    questions: readMiraUsage(userId).length,
  };
}

/** Everything the rows say about themselves, kept up to date while the rows are being used. */
function useMiraSettingsState(userId: string) {
  const [subscribe] = useState(() => (listener: () => void) => {
    const events = [ALO_EVENT, ALO_REMOTE_EVENT, MIRA_USAGE_EVENT, MIRA_VOICE_EVENT, "storage"];
    for (const event of events) window.addEventListener(event, listener);
    const stops = [
      subscribeAloOwner(listener),
      subscribeProviderMemory(listener),
      subscribeMiraReplyPreferences(userId, listener),
    ];
    return () => {
      for (const event of events) window.removeEventListener(event, listener);
      for (const stop of stops) stop();
    };
  });
  // As text, so that nothing is drawn again while nothing has changed.
  const read = () => JSON.stringify(readFacts(userId));
  const facts = JSON.parse(useSyncExternalStore(subscribe, read, read)) as ReturnType<
    typeof readFacts
  >;
  const voices = useDeviceVoices();
  const { voice } = getMiraSpeechSettings(voices, facts.reply.language, facts.voice);
  return miraSettingsState({ ...facts, voiceName: voice && miraVoiceName(voice) });
}

/** One row: what it is, how it is set, and under it the settings themselves once it is opened. */
function MiraSetting({
  icon,
  turn,
  title,
  state,
  startOpen = false,
  children,
}: {
  icon: LucideIcon;
  turn: number;
  title: string;
  state: string;
  startOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(startOpen);
  const [used, setUsed] = useState(startOpen);
  useEffect(() => {
    if (!startOpen) return;
    setOpen(true);
    setUsed(true);
  }, [startOpen]);
  return (
    <details
      className="mira-setting"
      open={open}
      onToggle={(event) => {
        if (event.target !== event.currentTarget) return;
        setOpen(event.currentTarget.open);
        if (event.currentTarget.open) setUsed(true);
      }}
    >
      <summary className="settings-place">
        <SettingsPlace icon={icon} turn={turn} title={title}>
          {state}
        </SettingsPlace>
      </summary>
      {used && <div className="mira-setting-body">{children}</div>}
    </details>
  );
}

/** Mira's settings, the same everywhere: in the settings of the app and in her chat. */
export function MiraAppSettingsControls({
  userId,
  providerNotice,
  onProviderSaved,
  onMedia,
}: {
  userId: string;
  /** Why nothing can be asked with what is chosen in the chat; then the access is unfolded. */
  providerNotice?: string | null;
  onProviderSaved?: () => void;
  onMedia?: () => void;
}) {
  const state = useMiraSettingsState(userId);
  const pet = useMiraMascotPreference(userId);
  const petName =
    pet.nickname || MIRA_MASCOTS.find(({ id }) => id === pet.mascot)?.label || "Alo Pet";
  return (
    <div className="mira-settings">
      <div className="settings-cover" {...settingsTone(state.ready ? 0 : 60)}>
        <span className="mira-settings-face" aria-hidden="true">
          <MiraMascot variant={pet.mascot} />
        </span>
        <p aria-live="polite">
          <strong>{state.head}</strong>
          <span>{state.way}</span>
        </p>
      </div>
      {/* Without any access the lines above say so already. */}
      {state.ready && providerNotice && (
        <p className="mira-settings-notice" role="status">
          {providerNotice}
        </p>
      )}
      <section aria-label="So ist Mira">
        <h2>So ist Mira</h2>
        <MiraSetting icon={MessageSquareText} turn={0} title="Antwortstil" state={state.reply}>
          <MiraReplyPreferences userId={userId} />
        </MiraSetting>
        <MiraSetting icon={AudioLines} turn={40} title="Miras Stimme" state={state.voice}>
          <MiraVoiceSettings userId={userId} />
        </MiraSetting>
        <MiraSetting icon={PawPrint} turn={140} title="Alo Pets" state={petName}>
          <MiraPetSettings userId={userId} />
        </MiraSetting>
      </section>
      <section aria-label="Zugang zur KI">
        <h2>Zugang zur KI</h2>
        <MiraSetting
          icon={KeyRound}
          turn={70}
          title="KI-Anbieter"
          state={state.access}
          startOpen={Boolean(providerNotice)}
        >
          <AiProviderSettings userId={userId} onSaved={onProviderSaved} compactRoute />
        </MiraSetting>
        {onMedia && (
          <button type="button" className="settings-place" onClick={onMedia}>
            <SettingsPlace icon={Clapperboard} turn={115} title="Text und Medien">
              Bilder, Videos und Text mit Runware
            </SettingsPlace>
          </button>
        )}
      </section>
      <section aria-label="Deine Daten">
        <h2>Deine Daten</h2>
        <MiraSetting icon={ShieldCheck} turn={-125} title="Datenfreigaben" state={state.grants}>
          <MiraContextControls userId={userId} />
        </MiraSetting>
        <MiraSetting
          icon={Send}
          turn={170}
          title="Daten, die beim Senden mitgehen"
          state={state.sent}
        >
          <MiraSentData userId={userId} />
        </MiraSetting>
        <MiraSetting
          icon={Mic}
          turn={-60}
          title="Spracheingabe"
          state="Das Mikrofon hört nur nach deinem Tipp"
        >
          <MiraSpeechPrivacySettings />
        </MiraSetting>
        <MiraSetting
          icon={ChartNoAxesColumn}
          turn={20}
          title="Nutzung und Aktivität"
          state={state.usage}
        >
          <MiraUsageSummary userId={userId} />
          <MiraActivityLog userId={userId} />
        </MiraSetting>
      </section>
    </div>
  );
}
