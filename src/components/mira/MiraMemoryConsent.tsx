import { useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { isMiraMemoryEnabled } from "@/lib/mira-memory";
import { saveConsentedMemory } from "@/lib/mira-memory-consent";

export function MiraMemoryConsent({ candidate, userId }: { candidate: string; userId: string }) {
  const currentEpoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const [epoch] = useState(getAloOwnerEpoch);
  const [hidden, setHidden] = useState(false);
  const [status, setStatus] = useState("");
  if (hidden || getAloOwner() !== userId || currentEpoch !== epoch) return null;
  let enabled = false;
  try {
    enabled = isMiraMemoryEnabled(userId);
  } catch {
    /* no write */
  }
  return (
    <section
      className="mt-2 rounded-2xl border border-border bg-card/60 p-3 text-sm"
      aria-label="Erinnerungsvorschlag"
    >
      <h4 className="font-semibold">Soll Mira sich das merken?</h4>
      <p className="mt-2 break-words">{candidate}</p>
      <p className="mt-2 text-xs text-muted-foreground">
        {enabled
          ? "Speichern ist freiwillig. Bei aktiviertem Gedächtnis kann diese Notiz in späteren KI-Anfragen verwendet werden."
          : "Das Langzeitgedächtnis ist ausgeschaltet. Du kannst es in den Mira-Einstellungen freigeben; hier wird nichts automatisch aktiviert."}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {enabled && status !== "Gespeichert." && status !== "Bereits vorhanden." && (
          <button
            type="button"
            className="min-h-11 rounded-xl bg-primary px-3 text-xs text-primary-foreground"
            onClick={() => {
              try {
                const result = saveConsentedMemory(userId, epoch, candidate);
                setStatus(result === "saved" ? "Gespeichert." : "Bereits vorhanden.");
              } catch (e) {
                setStatus(e instanceof Error ? e.message : "Nicht gespeichert.");
              }
            }}
          >
            Erinnerung speichern
          </button>
        )}
        <button
          type="button"
          className="min-h-11 rounded-xl border border-border px-3 text-xs"
          onClick={() => setHidden(true)}
        >
          {status ? "Schließen" : "Nicht speichern"}
        </button>
      </div>
      {status && (
        <p role="status" className="text-xs">
          {status}
        </p>
      )}
    </section>
  );
}
