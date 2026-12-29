import { useEffect, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import {
  formatMiraActivityTitle,
  MIRA_ACTIVITY_EVENT,
  readMiraActivity,
  undoMiraActivity,
  type MiraActivityEntry,
} from "@/lib/mira-activity-log";

/** Ehrliches lokales Protokoll: nur dieses Gerät, nie die Cloud. */
export function MiraActivityLog({ userId }: { userId: string }) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const [snapshot, setSnapshot] = useState<{
    userId: string;
    epoch: number;
    entries: MiraActivityEntry[];
  } | null>(null);
  const current =
    snapshot !== null &&
    snapshot.userId === userId &&
    snapshot.epoch === epoch &&
    getAloOwner() === userId;
  const entries = current ? snapshot.entries : [];
  const [message, setMessage] = useState("");
  const undo = (entry: MiraActivityEntry) => {
    try {
      setMessage(
        undoMiraActivity(userId, entry)
          ? "Zurückgenommen. Was du seitdem geändert hast, bleibt."
          : "Zurückgenommen.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Das ging nicht.");
    }
  };
  useEffect(() => {
    const refresh = () => {
      if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) {
        setSnapshot(null);
        return;
      }
      setSnapshot({ userId, epoch, entries: readMiraActivity(userId) });
    };
    refresh();
    window.addEventListener(MIRA_ACTIVITY_EVENT, refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener(MIRA_ACTIVITY_EVENT, refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [userId, epoch]);

  return (
    <section className="mt-3" aria-label="Was Mira gemacht hat">
      <div className="mb-1 text-xs font-semibold text-muted-foreground">
        Was Mira gemacht hat (7 Tage)
      </div>
      {!current ? (
        <p className="text-xs text-muted-foreground" role="status">
          Kontodaten werden geprüft.
        </p>
      ) : entries.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Keine lokal verfügbaren Mira-Aktivitäten für dieses Konto.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {entries.map((entry, index) => (
            <li key={entry.at + ":" + index} className="flex min-w-0 items-center gap-3 py-2">
              <span className="min-w-0 flex-1 break-words">
                <span className="block text-sm">{formatMiraActivityTitle(entry)}</span>
                <span className="text-xs text-muted-foreground">
                  {new Date(entry.at).toLocaleString("de-DE", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                  {entry.undone && ", zurückgenommen"}
                </span>
              </span>
              {entry.steps && !entry.undone && (
                <button
                  type="button"
                  className="min-h-11 shrink-0 rounded-xl bg-secondary px-3 text-xs font-semibold"
                  aria-label={"Rückgängig: " + formatMiraActivityTitle(entry)}
                  onClick={() => undo(entry)}
                >
                  Rückgängig
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p role="status" className="text-xs text-muted-foreground">
        {message}
      </p>
      <p className="mt-1 text-[10px] text-muted-foreground">
        Nur dieses Gerät; Anzeige der letzten 7 Tage. Browser- und Bedienungsereignisse ohne Ziele
        oder Texte. Ältere Labels werden beim nächsten Eintrag bereinigt.
      </p>
    </section>
  );
}
