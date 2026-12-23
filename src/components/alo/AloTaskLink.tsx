import { useState } from "react";
import { privateTaskLink, isPrivateTaskLinkId } from "@/lib/alo-task-link";

export function AloTaskLink({ id, canCopy }: { id: string; canCopy: () => boolean }) {
  const [status, setStatus] = useState("");
  if (!isPrivateTaskLinkId(id)) return null;
  const copy = async () => {
    try {
      if (!canCopy()) throw Error("Aufgabe nicht verfügbar.");
      const link = privateTaskLink(window.location.origin, id);
      if (!link || !navigator.clipboard?.writeText) throw Error("Link nicht verfügbar.");
      await navigator.clipboard.writeText(link);
      if (canCopy()) setStatus("Link kopiert.");
      else setStatus("");
    } catch {
      setStatus("Link nicht kopiert. Bitte Aufgabe und Zwischenablage prüfen.");
    }
  };
  return (
    <div className="space-y-1">
      <button type="button" className="alo-text-action min-h-11" onClick={() => void copy()}>
        Privaten Aufgabenlink kopieren
      </button>
      <p className="text-xs text-muted-foreground">
        Öffnet nur eine Aufgabe im angemeldeten Konto. Kein öffentlicher Zugriff; auf anderen
        Geräten muss die Aufgabe bereits verfügbar sein.
      </p>
      {status && (
        <p role="status" className="text-xs">
          {status}
        </p>
      )}
    </div>
  );
}
