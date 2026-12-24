import { MiraReplyPreferences } from "@/components/mira/MiraReplyPreferences";
import { useEffect, useRef } from "react";
import { ChevronRight, X } from "lucide-react";
import { AiProviderSettings } from "@/components/AiProviderSettings";
import { MiraActivityLog } from "./MiraActivityLog";
import { MiraSpeechPrivacySettings } from "./MiraSpeechPrivacySettings";
import { MiraUsageSummary } from "./MiraUsageSummary";

export function MiraAiSettingsScreen({
  userId,
  providerNotice,
  onClose,
  onProviderSaved,
  onMedia,
}: {
  userId: string;
  providerNotice?: string | null;
  onClose: () => void;
  onProviderSaved: () => void;
  onMedia: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => closeRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <main
      className="alo-tablet-mira alo-mira-sketch-page alo-mira-settings-screen"
      aria-labelledby="mira-ai-settings-title"
    >
      <header className="alo-mira-settings-head">
        <h1 id="mira-ai-settings-title">KI-Einstellungen</h1>
        <button ref={closeRef} type="button" className="alo-mira-settings-close" onClick={onClose}>
          <X size={16} aria-hidden="true" /> Schließen
        </button>
      </header>
      <div className="alo-mira-settings-scroll">
        {providerNotice && (
          <p className="alo-provider-detail" role="status">
            {providerNotice}
          </p>
        )}
        <MiraReplyPreferences userId={userId} />
        <AiProviderSettings userId={userId} onSaved={onProviderSaved} />
        <details className="alo-provider-disclosure">
          <summary>
            Spracheingabe & Datenschutz <ChevronRight size={15} aria-hidden="true" />
          </summary>
          <div className="alo-provider-detail">
            <MiraSpeechPrivacySettings />
          </div>
        </details>
        <details className="alo-provider-disclosure">
          <summary>
            Nutzung & Aktivität <ChevronRight size={15} aria-hidden="true" />
          </summary>
          <div className="alo-provider-detail">
            <MiraUsageSummary userId={userId} />
            <MiraActivityLog userId={userId} />
          </div>
        </details>
        <button type="button" className="alo-mira-settings-tool" onClick={onMedia}>
          Runware · Text & Medien
        </button>
      </div>
    </main>
  );
}
