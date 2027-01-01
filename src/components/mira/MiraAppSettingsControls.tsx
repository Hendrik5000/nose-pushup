import { useState, useSyncExternalStore } from "react";
import {
  AudioLines,
  Brain,
  ChartNoAxesColumn,
  Clapperboard,
  CodeXml,
  KeyRound,
  ListChecks,
  MessageSquareText,
  Mic,
  PawPrint,
  Send,
  ShieldCheck,
} from "lucide-react";
import { lazyPart, useWarmParts } from "@/components/alo/lazy-part";
import { AiProviderSettings } from "@/components/AiProviderSettings";
import { MiraContextControls } from "@/components/alo/MiraContextControls";
import { MiraSentData } from "@/components/alo/MiraSentData";
import { MiraActivityLog } from "@/components/mira/MiraActivityLog";
import { useMiraMascotPreference } from "@/components/mira/MiraCompanion";
import { MiraPetSettings } from "@/components/mira/MiraPetSettings";
import { MiraMascot } from "@/components/mira/MiraMascot";
import { MiraReplyPreferences } from "@/components/mira/MiraReplyPreferences";
import { MiraSpeechPrivacySettings } from "@/components/mira/MiraSpeechPrivacySettings";
import { MiraUsageSummary } from "@/components/mira/MiraUsageSummary";
import { MiraVoiceSettings } from "@/components/mira/MiraVoiceSettings";
import { SettingsFold } from "@/components/settings/SettingsFold";
import { SettingsPlace, settingsTone } from "@/components/settings/SettingsPieces";
import { getProviderVaultStatus, subscribeProviderMemory } from "@/lib/ai-provider-memory";
import {
  hasProviderCredential,
  isProviderReady,
  isSupportedProvider,
  loadProviders,
} from "@/lib/ai-providers";
import {
  ALO_EVENT,
  ALO_REMOTE_EVENT,
  getAloOwner,
  getMiraGrants,
  subscribeAloOwner,
} from "@/lib/alo-store";
import { isMiraMemoryEnabled, MIRA_MEMORY_CHANGED } from "@/lib/mira-memory";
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
import { readAccess } from "@/lib/mira-agent/saved";
import { useWorkMemory } from "@/lib/use-work-memory";
import "./mira-settings.css";

const MemorySettings = lazyPart(() =>
  import("@/components/MiraMemoryPanel").then((part) => part.MiraMemoryPanel),
);
const AgentSettings = lazyPart(() =>
  import("@/components/mira-agent/AgentSettings").then((part) => part.AgentSettings),
);
const AloCodeSettings = lazyPart(() =>
  import("@/components/alo-code/AloCodeSettings").then((part) => part.AloCodeSettings),
);

/** Fetched while the page is idle, so that their windows open complete. */
const WINDOWS = [AgentSettings, AloCodeSettings, MemorySettings];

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

function subscribeMemory(listener: () => void) {
  window.addEventListener(MIRA_MEMORY_CHANGED, listener);
  window.addEventListener("storage", listener);
  const stop = subscribeAloOwner(listener);
  return () => {
    window.removeEventListener(MIRA_MEMORY_CHANGED, listener);
    window.removeEventListener("storage", listener);
    stop();
  };
}

function agentState(userId: string): string {
  const { web, data } = readAccess(userId);
  if (!web && !data) return "Arbeitet nur mit dem, was du schreibst";
  return `Darf ${[web && "ins Internet", data && "in deine Alo-Daten"].filter(Boolean).join(" und ")} sehen`;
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
  useWarmParts(WINDOWS);
  const state = useMiraSettingsState(userId);
  const memoryEnabled = useSyncExternalStore(
    subscribeMemory,
    () => getAloOwner() === userId && isMiraMemoryEnabled(userId),
    () => false,
  );
  const pet = useMiraMascotPreference(userId);
  const [agent, setAgent] = useState(() => agentState(userId));
  const { place } = useWorkMemory(userId, "code");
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
        <SettingsFold icon={MessageSquareText} turn={0} title="Antwortstil" state={state.reply}>
          <MiraReplyPreferences userId={userId} />
        </SettingsFold>
        <SettingsFold icon={AudioLines} turn={40} title="Miras Stimme" state={state.voice}>
          <MiraVoiceSettings userId={userId} />
        </SettingsFold>
        <SettingsFold icon={PawPrint} turn={140} title="Alo Pets" state={petName}>
          <MiraPetSettings userId={userId} />
        </SettingsFold>
      </section>
      <section aria-label="Zugang zur KI">
        <h2>Zugang zur KI</h2>
        <SettingsFold
          id="access"
          icon={KeyRound}
          turn={70}
          title="KI-Anbieter"
          state={state.access}
          startOpen={Boolean(providerNotice)}
        >
          <AiProviderSettings userId={userId} onSaved={onProviderSaved} compactRoute />
        </SettingsFold>
        {onMedia && (
          <button type="button" className="settings-place" onClick={onMedia}>
            <SettingsPlace icon={Clapperboard} turn={115} title="Text und Medien">
              Bilder, Videos und Text mit Runware
            </SettingsPlace>
          </button>
        )}
      </section>
      <section aria-label="Agent und Alo Code">
        <h2>Agent und Alo Code</h2>
        <SettingsFold id="agent" icon={ListChecks} turn={-20} title="Agent" state={agent}>
          <AgentSettings userId={userId} onChange={() => setAgent(agentState(userId))} />
        </SettingsFold>
        <SettingsFold
          id="alo-code"
          icon={CodeXml}
          turn={85}
          title="Alo Code"
          state={place ? `Verbunden mit ${place}` : "Noch kein Repository verbunden"}
        >
          <AloCodeSettings userId={userId} />
        </SettingsFold>
      </section>
      <section aria-label="Deine Daten">
        <h2>Deine Daten</h2>
        <SettingsFold
          id="memory"
          icon={Brain}
          turn={-95}
          title="Mira-Gedächtnis"
          state={
            memoryEnabled ? "Aktiv · Erinnerungen verwalten" : "Aus · nur nach deiner Zustimmung"
          }
        >
          <MemorySettings userId={userId} />
        </SettingsFold>
        <SettingsFold icon={ShieldCheck} turn={-125} title="Datenfreigaben" state={state.grants}>
          <MiraContextControls userId={userId} />
        </SettingsFold>
        <SettingsFold
          icon={Send}
          turn={170}
          title="Daten, die beim Senden mitgehen"
          state={state.sent}
        >
          <MiraSentData userId={userId} />
        </SettingsFold>
        <SettingsFold
          icon={Mic}
          turn={-60}
          title="Spracheingabe"
          state="Das Mikrofon hört nur nach deinem Tipp"
        >
          <MiraSpeechPrivacySettings />
        </SettingsFold>
        <SettingsFold
          icon={ChartNoAxesColumn}
          turn={20}
          title="Nutzung und Aktivität"
          state={state.usage}
        >
          <MiraUsageSummary userId={userId} />
          <MiraActivityLog userId={userId} />
        </SettingsFold>
      </section>
    </div>
  );
}
