import { useEffect, useState } from "react";
import {
  CENTRAL_PREFERENCE_CONFLICT_KEYS,
  getCentralPreferenceConflict,
  hasCentralPreferenceBackup,
  resolveCentralPreferenceConflict,
  restoreCentralPreferenceBackup,
  subscribeAccountPreference,
  type CentralConflictKey,
} from "@/lib/account-preferences-sync";
import type { PreferenceValue } from "@/lib/account-preferences";

const LABELS: Record<CentralConflictKey, string> = {
  "profile-look": "Profilbanner und Rahmen",
  "mira-model": "Mira-Modell",
  "mira-gemini-mode": "Gemini-Modell",
  "mira-reply": "Mira-Antwortstil",
  "mira-mascot": "Mira-Begleiter",
  "mira-tempo": "Mira-Sprechtempo",
  "marketplace-interests": "Marketplace-Interessen",
  "life-look": "Life-RPG-Darstellung",
  "space-schedule": "Alo Spaces",
};

function describe(key: CentralConflictKey, value: PreferenceValue): string {
  if (typeof value === "string") {
    const known: Record<string, string> = {
      auto: "Automatisch",
      calm: "Ruhig",
      normal: "Normal",
      brisk: "Schnell",
    };
    return known[value] ?? value;
  }
  if (Array.isArray(value)) return value.length ? value.join(", ") : "Keine Interessen";
  if (key === "profile-look" && "banner" in value)
    return (
      (value.banner === "own" ? "Eigenes Bild" : "Banner " + (Number(value.banner) + 1)) +
      (value.frame ? " · Rahmen an" : " · Rahmen aus")
    );
  if (key === "mira-reply" && "length" in value)
    return [value.length, value.language, value.address, value.tone].filter(Boolean).join(" · ");
  if (key === "life-look" && "frame" in value && "badge" in value)
    return [value.frame || "Kein Rahmen", value.badge || "Kein Abzeichen"].join(" · ");
  if (key === "space-schedule" && "school" in value && "auto" in value) {
    const time = (minute: number) =>
      String(Math.floor(minute / 60)).padStart(2, "0") + ":" + String(minute % 60).padStart(2, "0");
    return [
      value.auto ? "Automatisch" : (value.chosen ?? "Eigene Übersicht"),
      "Schule " + time(value.school),
      "Gym " + time(value.gym),
      "Gaming " + time(value.gaming),
      "Nacht " + time(value.night),
    ].join(" · ");
  }
  return "Abweichende persönliche Konfiguration";
}

/** The account-only typed preferences, never credentials or arbitrary device storage. */
export function AccountPreferenceConflicts({ owner }: { owner: string }) {
  const [, setRevision] = useState(0);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const changed = () => setRevision((n) => n + 1);
    const stop = CENTRAL_PREFERENCE_CONFLICT_KEYS.map((key) =>
      subscribeAccountPreference(owner, key, changed, true),
    );
    changed();
    return () => stop.forEach((unsubscribe) => unsubscribe());
  }, [owner]);
  const conflicts = CENTRAL_PREFERENCE_CONFLICT_KEYS.flatMap((key) => {
    const record = getCentralPreferenceConflict(owner, key);
    return record ? [record] : [];
  });
  const backups = CENTRAL_PREFERENCE_CONFLICT_KEYS.filter((key) =>
    hasCentralPreferenceBackup(owner, key),
  );
  const actionClass = "min-h-11 rounded-xl border border-border px-3 py-2 text-sm font-medium";
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Wenn zwei Geräte unterschiedliche Einstellungen haben, entscheidest du, welche Version Alo
        behalten soll. API-Schlüssel werden hier nicht angezeigt.
      </p>
      {!conflicts.length && (
        <p className="text-sm text-muted-foreground">
          Keine bekannten Konflikte in diesen Kontoeinstellungen.
        </p>
      )}
      {conflicts.map((item) => (
        <div key={item.key} className="space-y-2 rounded-xl border border-border p-3">
          <h3 className="text-sm font-semibold">{LABELS[item.key]}</h3>
          <p className="text-sm">
            <span className="text-muted-foreground">Dieses Gerät:</span>{" "}
            {describe(item.key, item.local)}
          </p>
          <p className="text-sm">
            <span className="text-muted-foreground">Konto:</span> {describe(item.key, item.remote)}
          </p>
          <div className="flex flex-wrap gap-2">
            {([true, false] as const).map((useLocal) => (
              <button
                type="button"
                className={actionClass}
                key={String(useLocal)}
                onClick={() => {
                  const ok = resolveCentralPreferenceConflict(owner, item, useLocal);
                  setMessage(
                    ok
                      ? "Auswahl übernommen. Cloud-Abgleich folgt."
                      : "Die Version hat sich geändert. Bitte erneut prüfen.",
                  );
                  setRevision((n) => n + 1);
                }}
              >
                {useLocal ? "Dieses Gerät behalten" : "Kontoversion übernehmen"}
              </button>
            ))}
          </div>
        </div>
      ))}
      {backups.map((key) => (
        <button
          key={key}
          type="button"
          className={actionClass + " w-full text-left"}
          onClick={() => {
            const ok = restoreCentralPreferenceBackup(owner, key);
            setMessage(
              ok
                ? "Lokale Sicherung wiederhergestellt. Cloud-Abgleich folgt."
                : "Sicherung konnte nicht übernommen werden.",
            );
            setRevision((n) => n + 1);
          }}
        >
          Lokale Sicherung: {LABELS[key]} wiederherstellen
        </button>
      ))}
      {message && (
        <p aria-live="polite" role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
    </div>
  );
}
