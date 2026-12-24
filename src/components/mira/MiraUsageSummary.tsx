import { useEffect, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { MIRA_USAGE_EVENT, readMiraUsage, type MiraUsageEntry } from "@/lib/mira-usage";

/** Ehrliche lokale Nutzungsuebersicht: nur Anfragen-Zaehlung, keine Token- oder Kostenzahlen. */
export function MiraUsageSummary({ userId }: { userId: string }) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const [snapshot, setSnapshot] = useState<{
    userId: string;
    epoch: number;
    entries: MiraUsageEntry[];
  } | null>(null);
  const current =
    snapshot !== null &&
    snapshot.userId === userId &&
    snapshot.epoch === epoch &&
    getAloOwner() === userId;
  const entries = current ? snapshot.entries : [];
  const textEntries = entries.filter((entry) => entry.kind === "text");
  const unknownEntries = entries.filter((entry) => entry.kind !== "text");
  useEffect(() => {
    const refresh = () => {
      if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) {
        setSnapshot(null);
        return;
      }
      setSnapshot({ userId, epoch, entries: readMiraUsage(userId) });
    };
    refresh();
    window.addEventListener(MIRA_USAGE_EVENT, refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener(MIRA_USAGE_EVENT, refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [userId, epoch]);

  return (
    <section className="mt-3" aria-label="Nutzung auf diesem Gerät">
      <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
        Nutzung auf diesem Gerät
      </div>
      {!current ? (
        <p className="text-xs text-muted-foreground" role="status">
          Kontodaten werden geprüft.
        </p>
      ) : entries.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Keine lokal verfügbaren Mira-Anfragen für dieses Konto.
        </p>
      ) : (
        <div className="space-y-2">
          {(
            [
              { label: "Textanfragen", rows: textEntries },
              { label: "Ältere Anfragen ohne Funktionszuordnung", rows: unknownEntries },
            ] as const
          )
            .filter(({ rows }) => rows.length > 0)
            .map(({ label, rows }) => (
              <div key={label}>
                <h4 className="text-xs font-medium text-muted-foreground">{label}</h4>
                <ul className="grid gap-1 text-xs">
                  {rows.map((entry) => (
                    <li
                      key={JSON.stringify([entry.provider, entry.model, entry.kind])}
                      className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-1"
                    >
                      <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                        {entry.provider + " · " + entry.model}
                      </span>
                      <span className="shrink-0 text-muted-foreground">
                        {entry.count.toLocaleString("de-DE")}
                        {entry.count === 1 ? " Anfrage" : " Anfragen"}
                        {entry.errors
                          ? ", " + entry.errors.toLocaleString("de-DE") + " Fehler"
                          : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
        </div>
      )}
      {current && (
        <p className="mt-2 text-xs text-muted-foreground">Bildgenerierung: hier nicht erfasst.</p>
      )}
      <p className="mt-1 text-[10px] text-muted-foreground">
        Nur lokal erfasste Anfragen und gemeldete Fehler. Keine vollständige Abrechnung, keine
        Token- oder Kostenzahlen.
      </p>
    </section>
  );
}
