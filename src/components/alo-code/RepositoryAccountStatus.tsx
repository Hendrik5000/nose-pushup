import { useCallback, useState, useSyncExternalStore } from "react";
import {
  getAccountPreferenceStatus,
  readAccountPreference,
  resolveCodeRepositoryConflict,
  saveAccountPreference,
  subscribeAccountPreference,
} from "@/lib/account-preferences-sync";
import { validCodeRepository } from "@/lib/alo-code-repository-preference";

const KEY = "alo-code-repository" as const;
export function useRepositoryAccount(owner: string) {
  const subscribe = useCallback(
    (listener: () => void) => subscribeAccountPreference(owner, KEY, listener, true),
    [owner],
  );
  const snapshot = useSyncExternalStore(
    subscribe,
    () => {
      const value = readAccountPreference(owner, KEY);
      return JSON.stringify([
        validCodeRepository(value) ? value : null,
        getAccountPreferenceStatus(owner, KEY),
      ]);
    },
    () => '[null,"local"]',
  );
  const [value, status] = JSON.parse(snapshot) as [
    string | null,
    "local" | "pending" | "synced" | "conflict",
  ];
  return { value, status };
}

export function RepositoryAccountStatus({
  owner,
  active,
  onAccountChoice,
  allowForget = false,
}: {
  owner: string;
  active?: string;
  onAccountChoice?: () => void;
  allowForget?: boolean;
}) {
  const { value, status } = useRepositoryAccount(owner);
  const [confirm, setConfirm] = useState(false);
  const [notice, setNotice] = useState("");
  if (value === null) return null;
  const resolve = (local: boolean) => {
    if (resolveCodeRepositoryConflict(owner, local)) {
      onAccountChoice?.();
      setNotice("Abgleich angefordert.");
    } else setNotice("Abgleich nicht bestätigt.");
  };
  return (
    <div className="space-y-2 text-sm" aria-label="Repository-Kontoabgleich">
      {status === "synced" ? (
        <p role="status">{value ? "Repository im Konto gespeichert." : "Kontoauswahl entfernt."}</p>
      ) : status === "pending" ? (
        <p role="status">Repository-Abgleich ausstehend.</p>
      ) : status === "conflict" ? (
        <>
          <p role="status">
            Das Repository auf diesem Gerät und im Konto unterscheiden sich. Welche Auswahl möchtest
            du behalten?
          </p>
          <div className="work-buttons">
            <button type="button" onClick={() => resolve(true)}>
              Dieses Gerät übernehmen
            </button>
            <button type="button" onClick={() => resolve(false)}>
              Kontoauswahl übernehmen
            </button>
          </div>
        </>
      ) : (
        <p role="status">Repository derzeit nur auf diesem Gerät.</p>
      )}
      {active && value && active.toLowerCase() !== value.toLowerCase() && (
        <p>
          Gespeicherte Kontoauswahl: {value}. Deine aktive GitHub-Verbindung bleibt unverändert.
        </p>
      )}
      {value &&
        allowForget &&
        (confirm ? (
          <div className="work-buttons">
            <button
              type="button"
              onClick={() => {
                if (saveAccountPreference(owner, KEY, "")) {
                  onAccountChoice?.();
                  setNotice("Entfernen zum Kontoabgleich vorgemerkt.");
                } else setNotice("Konnte nicht gespeichert werden.");
                setConfirm(false);
              }}
            >
              Auswahl entfernen bestätigen
            </button>
            <button type="button" onClick={() => setConfirm(false)}>
              Abbrechen
            </button>
          </div>
        ) : (
          <button type="button" className="code-link" onClick={() => setConfirm(true)}>
            Gespeicherte Auswahl entfernen
          </button>
        ))}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
