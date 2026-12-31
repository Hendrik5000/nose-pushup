import { useState, useSyncExternalStore } from "react";
import {
  getAccountPreferenceStatus,
  hasDockLocalBackup,
  resolveDockAccountConflict,
  restoreDockLocalBackup,
  subscribeAccountPreference,
} from "@/lib/account-preferences-sync";

export function DockAccountCloudStatus({ owner }: { owner: string }) {
  const sync = useSyncExternalStore(
    (onChange) => subscribeAccountPreference(owner, "dock-layout", onChange, true),
    () => getAccountPreferenceStatus(owner, "dock-layout"),
    () => "local" as const,
  );
  const [failed, setFailed] = useState(false);
  const [confirmBackup, setConfirmBackup] = useState(false);
  return (
    <section
      className="rounded-xl border border-border p-3 text-xs"
      aria-label="Dock-Kontoabgleich"
    >
      <p role="status" aria-live="polite">
        {sync === "synced"
          ? "Dock, Ordner und Profile sind im Konto gespeichert."
          : sync === "pending"
            ? "Lokal gespeichert. Tippe auf Fertig, damit der Kontoabgleich läuft."
            : sync === "conflict"
              ? "Die Geräte oder gespeicherten Anordnungen unterscheiden sich. Deine lokale Fassung bleibt erhalten."
              : "Dock-Anordnungen werden zunächst auf diesem Gerät gespeichert."}
      </p>
      {sync === "conflict" && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            className="min-h-11 rounded-xl border border-border px-3"
            onClick={() => setFailed(!resolveDockAccountConflict(owner, true))}
          >
            Dieses Dock im Konto verwenden
          </button>
          <button
            type="button"
            className="min-h-11 rounded-xl border border-border px-3"
            onClick={() => setFailed(!resolveDockAccountConflict(owner, false))}
          >
            Kontodock übernehmen
          </button>
        </div>
      )}
      {hasDockLocalBackup(owner) &&
        sync !== "pending" &&
        (confirmBackup ? (
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              className="min-h-11 rounded-xl border border-border px-3"
              onClick={() => {
                setFailed(!restoreDockLocalBackup(owner));
                setConfirmBackup(false);
              }}
            >
              Wiederherstellen bestätigen
            </button>
            <button
              type="button"
              className="min-h-11 rounded-xl px-3"
              onClick={() => setConfirmBackup(false)}
            >
              Abbrechen
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="mt-2 min-h-11 rounded-xl border border-border px-3"
            onClick={() => setConfirmBackup(true)}
          >
            Vorheriges lokales Dock wiederherstellen
          </button>
        ))}
      {failed && (
        <p role="alert" className="mt-2 text-destructive">
          Anordnung konnte nicht sicher übernommen werden.
        </p>
      )}
    </section>
  );
}
