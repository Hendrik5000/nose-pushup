import { useState, useSyncExternalStore } from "react";
import {
  getAccountPreferenceStatus,
  hasDashboardLocalBackup,
  resolveDashboardAccountConflict,
  restoreDashboardLocalBackup,
  subscribeAccountPreference,
} from "@/lib/account-preferences-sync";

export function HomeLayoutCloudStatus({ owner }: { owner: string }) {
  const sync = useSyncExternalStore(
    (onChange) => subscribeAccountPreference(owner, "dashboard-layout", onChange, true),
    () => getAccountPreferenceStatus(owner, "dashboard-layout"),
    () => "local" as const,
  );
  const [error, setError] = useState(false);
  return (
    <div className="mb-3 rounded-xl border border-border px-3 py-2 text-xs">
      <p role="status" aria-live="polite">
        {sync === "synced"
          ? "Widget-Seiten und Anordnungen im Konto gespeichert."
          : sync === "pending"
            ? "Auf diesem Gerät gespeichert. Konto-Synchronisierung ausstehend."
            : sync === "conflict"
              ? "Das Konto und dieses Gerät haben unterschiedliche Layouts oder lokale Daten sind nicht lesbar. Dein Layout bleibt erhalten."
              : "Widget-Anordnungen werden zunächst auf diesem Gerät gespeichert."}
      </p>
      {sync === "conflict" && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            className="min-h-11 rounded-xl border border-border px-3"
            onClick={() => setError(!resolveDashboardAccountConflict(owner, true))}
          >
            Dieses Layout im Konto verwenden
          </button>
          <button
            type="button"
            className="min-h-11 rounded-xl border border-border px-3"
            onClick={() => setError(!resolveDashboardAccountConflict(owner, false))}
          >
            Kontolayout übernehmen
          </button>
        </div>
      )}
      {hasDashboardLocalBackup(owner) && sync !== "pending" && (
        <button
          type="button"
          className="mt-2 min-h-11 rounded-xl border border-border px-3"
          onClick={() => setError(!restoreDashboardLocalBackup(owner))}
        >
          Vorheriges lokales Layout wiederherstellen
        </button>
      )}
      {error && (
        <p role="alert" className="mt-1 text-destructive">
          Layout konnte nicht sicher übernommen werden.
        </p>
      )}
    </div>
  );
}
