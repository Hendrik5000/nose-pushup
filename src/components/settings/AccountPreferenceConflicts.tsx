import { useEffect, useState } from "react";
import {
  CENTRAL_PREFERENCE_CONFLICT_KEYS,
  getAccountPreferenceReadPhase,
  getAccountPreferenceStatus,
  getCentralPreferenceConflict,
  hasCentralPreferenceBackup,
  requestAccountPreferenceSync,
  resolveCentralPreferenceConflict,
  restoreCentralPreferenceBackup,
  subscribeAccountPreference,
  subscribeAccountPreferenceReadPhase,
  type CentralConflictKey,
} from "@/lib/account-preferences-sync";
import {
  ACCOUNT_PREFERENCE_KEYS,
  isBannerPicture,
  type PreferenceValue,
} from "@/lib/account-preferences";
import {
  ACCOUNT_PREFERENCE_LABELS as LABELS,
  ACCOUNT_PREFERENCE_STATUS_LABELS,
  summarizeAccountPreferenceStatus,
} from "@/lib/account-preference-status";
import { THEMES } from "@/lib/theme";

function describe(key: CentralConflictKey, value: PreferenceValue): string {
  if (key === "alo-code-repository" && typeof value === "string") return value || "Kein Repository";
  if (key === "weight-unit") return value === "kg" ? "Kilogramm (kg)" : "Pfund (lb)";
  if (typeof value === "string") {
    const known: Record<string, string> = {
      auto: "Automatisch",
      calm: "Ruhig",
      normal: "Normal",
      brisk: "Schnell",
    };
    return known[value] ?? value;
  }
  if (Array.isArray(value)) {
    if (key === "game-favorites") {
      const names: Record<string, string> = {
        "grid-defense": "Grid Defense",
        kupferkern: "Kupferkern",
        "neon-starfighter": "Neon Starfighter",
        chess: "Schach",
        "neonhain-city-drive": "Neonhain",
      };
      return value.length
        ? value.map((game) => names[game] ?? game).join(", ")
        : "Keine Spielfavoriten";
    }
    if (key === "theme-favorites")
      return value.length
        ? value.map((id) => THEMES.find((theme) => theme.id === id)?.label ?? id).join(", ")
        : "Keine Farbwelt-Favoriten";
    return value.length ? value.join(", ") : "Keine Interessen";
  }
  if (key === "profile-look" && "banner" in value)
    return (
      (value.banner === "own" ? "Eigenes Bild" : "Banner " + (Number(value.banner) + 1)) +
      (value.frame ? " · Rahmen an" : " · Rahmen aus") +
      " · Position " +
      value.place +
      "%"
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

function BannerPreview({ value, label }: { value: PreferenceValue; label: string }) {
  if (
    typeof value !== "object" ||
    Array.isArray(value) ||
    !("banner" in value) ||
    value.banner !== "own" ||
    !isBannerPicture(value.picture) ||
    !value.picture
  )
    return null;
  return (
    <img
      src={value.picture}
      alt={label}
      className="h-20 w-full rounded-lg object-cover"
      style={{ objectPosition: `center ${value.place}%` }}
    />
  );
}

/** The account-only typed preferences, never credentials or arbitrary device storage. */
export function AccountPreferenceConflicts({ owner }: { owner: string }) {
  const [, setRevision] = useState(0);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const changed = () => setRevision((n) => n + 1);
    const stop = ACCOUNT_PREFERENCE_KEYS.map((key) =>
      subscribeAccountPreference(owner, key, changed, true),
    );
    stop.push(subscribeAccountPreferenceReadPhase(owner, changed));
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
  const overview = summarizeAccountPreferenceStatus((key) =>
    getAccountPreferenceStatus(owner, key),
  );
  const readPhase = getAccountPreferenceReadPhase(owner);
  const readLabels = {
    idle: "Cloud-Verbindung noch nicht geprüft.",
    checking: "Cloud-Daten werden abgerufen …",
    checked: "Cloud-Daten abgerufen. Speicherstatus siehe unten.",
    unavailable: "Cloud-Daten konnten nicht abgerufen werden. Lokale Änderungen bleiben erhalten.",
  };
  const actionClass = "min-h-11 rounded-xl border border-border px-3 py-2 text-sm font-medium";
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Wenn zwei Geräte unterschiedliche Einstellungen haben, entscheidest du, welche Version Alo
        behalten soll. API-Schlüssel werden hier nicht angezeigt.
      </p>
      <details className="rounded-xl border border-border px-3">
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">
          Cloud-Abgleich: {overview.counts.synced} von {overview.rows.length} zuletzt bestätigt
        </summary>
        <p className="pb-3 text-xs text-muted-foreground">
          Die Anzeige betrifft nur diese Kontoeinstellungen. Nicht bestätigt bedeutet, dass Alo in
          dieser Sitzung noch keinen erfolgreichen Abgleich nachweisen kann. API-Schlüssel werden
          separat in Mira verwaltet.
        </p>
        <div className="mb-3 space-y-2">
          <p role="status" className="text-sm text-muted-foreground">
            {readLabels[readPhase]}
          </p>
          <button
            type="button"
            className={actionClass + " w-full disabled:opacity-50"}
            disabled={readPhase === "checking"}
            onClick={() => {
              const result = requestAccountPreferenceSync(owner);
              setMessage(
                result === "requested"
                  ? "Abgleich angefordert. Konflikte bleiben unverändert."
                  : result === "offline"
                    ? "Gerade offline. Alo versucht es bei Wiederverbindung erneut."
                    : "Der Kontenabgleich ist in dieser Sitzung nicht aktiv.",
              );
            }}
          >
            Jetzt abgleichen
          </button>
        </div>
        <dl aria-label="Cloud-Status der Einstellungen" className="divide-y divide-border">
          {overview.rows.map((row) => (
            <div
              key={row.key}
              className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2 text-sm"
            >
              <dt className="min-w-0 break-words">{row.label}</dt>
              <dd className={row.status === "conflict" ? "font-medium" : "text-muted-foreground"}>
                {ACCOUNT_PREFERENCE_STATUS_LABELS[row.status]}
              </dd>
            </div>
          ))}
        </dl>
      </details>
      {overview.counts.conflict > conflicts.length && (
        <p className="text-sm text-muted-foreground">
          Weitere Konflikte oder nicht lesbare Einstellungen kannst du im jeweiligen Bereich
          überprüfen.
        </p>
      )}
      {!conflicts.length && overview.counts.conflict === 0 && (
        <p className="text-sm text-muted-foreground">
          Keine bekannten Konflikte in diesen Kontoeinstellungen.
        </p>
      )}
      {conflicts.map((item) => (
        <section
          key={item.key}
          aria-label={LABELS[item.key]}
          className="space-y-2 rounded-xl border border-border p-3"
        >
          <h3 className="text-sm font-semibold">{LABELS[item.key]}</h3>
          <p className="break-words text-sm">
            <span className="text-muted-foreground">Dieses Gerät:</span>{" "}
            {describe(item.key, item.local)}
          </p>
          {item.key === "profile-look" && (
            <BannerPreview value={item.local} label="Profilbanner dieses Geräts" />
          )}
          <p className="break-words text-sm">
            <span className="text-muted-foreground">Konto:</span> {describe(item.key, item.remote)}
          </p>
          {item.key === "profile-look" && (
            <BannerPreview value={item.remote} label="Profilbanner der Kontoversion" />
          )}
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
        </section>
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
