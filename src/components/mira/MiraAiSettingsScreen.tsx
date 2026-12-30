import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { MiraAppSettingsControls } from "./MiraAppSettingsControls";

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
        <h1 id="mira-ai-settings-title">Mira-Einstellungen</h1>
        <button ref={closeRef} type="button" className="alo-mira-settings-close" onClick={onClose}>
          <X size={16} aria-hidden="true" /> Schließen
        </button>
      </header>
      <div className="alo-mira-settings-scroll">
        <MiraAppSettingsControls
          userId={userId}
          providerNotice={providerNotice}
          onProviderSaved={onProviderSaved}
          onMedia={onMedia}
        />
      </div>
    </main>
  );
}
