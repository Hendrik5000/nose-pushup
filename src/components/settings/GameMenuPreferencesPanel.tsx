import { useCallback, useEffect, useId, useState, useSyncExternalStore } from "react";
import { gameControlKey, projectGameAccountControls } from "@/lib/game-account-controls";
import {
  getAccountPreferenceStatus,
  saveAccountPreference,
  subscribeAccountPreference,
  resolveGameControlConflict,
  hasGameControlBackup,
  restoreGameControlBackup,
} from "@/lib/account-preferences-sync";
import { Switch } from "@/components/ui/switch";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import {
  DEFAULT_GAME_MENU_PREFERENCES,
  isNeonhainQuality,
  isNeonhainSteering,
  readGameMenuPreferences,
  writeGameMenuPreferences,
  type GameMenuPreferences,
  type GameMenuSettingsId,
} from "@/lib/game-menu-preferences";
import "./game-menu-preferences.css";

export function useGameMenuPreferences(userId: string, game: GameMenuSettingsId) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, () => 0);
  const scope = getAloOwner() === userId ? { userId, game, epoch } : null;
  const preferenceKey = gameControlKey(game);
  const sync = useSyncExternalStore(
    (listener) => subscribeAccountPreference(userId, preferenceKey, listener, true),
    () => getAccountPreferenceStatus(userId, preferenceKey),
    () => "local" as const,
  );
  const [stored, setStored] = useState<{
    userId: string;
    game: GameMenuSettingsId;
    epoch: number;
    value: GameMenuPreferences;
    status: "saved" | "failed";
  } | null>(null);
  useEffect(
    () => subscribeAccountPreference(userId, preferenceKey, () => setStored(null)),
    [userId, preferenceKey],
  );
  const current =
    scope && stored?.userId === userId && stored.game === game && stored.epoch === epoch
      ? stored
      : null;
  const value =
    current?.value ??
    (scope ? readGameMenuPreferences(userId, game) : DEFAULT_GAME_MENU_PREFERENCES);

  const update = useCallback(
    <K extends keyof GameMenuPreferences>(key: K, checked: GameMenuPreferences[K]) => {
      if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) return;
      const value = readGameMenuPreferences(userId, game);
      const next = { ...value, [key]: checked };
      const saved =
        key === "showHints" || key === "reduceMenuMotion"
          ? saveAccountPreference(userId, preferenceKey, projectGameAccountControls(next))
          : writeGameMenuPreferences(userId, game, next);
      setStored({
        userId,
        game,
        epoch,
        value: saved ? next : { ...value },
        status: saved ? "saved" : "failed",
      });
    },
    [userId, game, epoch, preferenceKey],
  );
  return {
    value,
    update,
    status: current?.status ?? "idle",
    available: Boolean(scope),
    sync,
    chooseLocal: () => Boolean(scope) && resolveGameControlConflict(userId, preferenceKey, true),
    chooseCloud: () => Boolean(scope) && resolveGameControlConflict(userId, preferenceKey, false),
    hasBackup: Boolean(scope) && hasGameControlBackup(userId, preferenceKey),
    restoreBackup: () => Boolean(scope) && restoreGameControlBackup(userId, preferenceKey),
  };
}

type PanelProps = ReturnType<typeof useGameMenuPreferences> & {
  game: GameMenuSettingsId;
};

/** Same actual controls in the app settings and the native paused game menu. */
export function GameMenuPreferencesPanel({
  game,
  value,
  update,
  status,
  available,
  sync,
  chooseLocal,
  chooseCloud,
  hasBackup,
  restoreBackup,
}: PanelProps) {
  const id = useId();
  const [conflictError, setConflictError] = useState(false);
  return (
    <section className="alo-game-settings-controls" aria-label="Spieleinstellungen">
      <h3>Darstellung &amp; Hilfen</h3>
      <div className="alo-game-settings-row">
        <label htmlFor={id + "-hints"}>
          <strong>{game === "darts" ? "Finish-Hinweise" : "Steuerungshinweise"}</strong>
          <small>
            {game === "darts"
              ? "Mögliche Restpunkt-Kombinationen anzeigen."
              : "Optionale Bedienungshinweise im Spiel anzeigen."}
          </small>
        </label>
        <Switch
          id={id + "-hints"}
          checked={value.showHints}
          disabled={!available}
          onCheckedChange={(checked) => update("showHints", checked)}
        />
      </div>
      <div className="alo-game-settings-row">
        <label htmlFor={id + "-motion"}>
          <strong>Menübewegungen reduzieren</strong>
          <small>Weniger Animationen und Übergänge in Menüs; Spieltempo bleibt gleich.</small>
        </label>
        <Switch
          id={id + "-motion"}
          checked={value.reduceMenuMotion}
          disabled={!available}
          onCheckedChange={(checked) => update("reduceMenuMotion", checked)}
        />
      </div>
      {game === "neonhain-city-drive" && (
        <>
          <h3>Grafik &amp; Lenkung</h3>
          <div className="alo-game-settings-row">
            <label htmlFor={id + "-quality"}>
              <strong>Grafikqualität</strong>
              <small>Die tatsächliche Grafikqualität des Spiels.</small>
            </label>
            <select
              id={id + "-quality"}
              value={value.neonhainQuality ?? ""}
              disabled={!available}
              className="alo-game-settings-select"
              onChange={(event) => {
                if (isNeonhainQuality(event.target.value))
                  update("neonhainQuality", event.target.value);
              }}
            >
              <option value="" disabled>
                Spielstandard
              </option>
              <option value="auto">Auto</option>
              <option value="0.6">Leicht</option>
              <option value="0.85">Mittel</option>
              <option value="1.25">Detailreich</option>
            </select>
          </div>
          <div className="alo-game-settings-row">
            <label htmlFor={id + "-steering"}>
              <strong>Lenkung</strong>
              <small>Empfindlichkeit der echten Fahrsteuerung.</small>
            </label>
            <select
              id={id + "-steering"}
              value={value.neonhainSteering ?? ""}
              disabled={!available}
              className="alo-game-settings-select"
              onChange={(event) => {
                if (isNeonhainSteering(event.target.value))
                  update("neonhainSteering", event.target.value);
              }}
            >
              <option value="" disabled>
                Spielstandard
              </option>
              <option value="precise">Präzise</option>
              <option value="balanced">Ausgeglichen</option>
              <option value="direct">Direkt</option>
            </select>
          </div>
        </>
      )}
      <p className="text-xs text-muted-foreground" role="status">
        {!available
          ? "Einstellungen warten auf dein Konto."
          : status === "failed"
            ? "Nicht gespeichert. Prüfe den lokalen Speicher und versuche es erneut."
            : sync === "conflict"
              ? "Ein anderes Gerät hat abweichende Hilfen. Deine lokale Auswahl bleibt erhalten."
              : sync === "synced"
                ? "Steuerungshinweise und Menübewegung sind im Konto gespeichert."
                : sync === "pending"
                  ? "Lokal gespeichert. Konto-Synchronisierung ausstehend."
                  : status === "saved"
                    ? "Auf diesem Gerät gespeichert."
                    : "Gilt für dieses Spiel und dein Konto auf diesem Gerät."}
      </p>
      {game === "neonhain-city-drive" && (
        <p className="text-xs text-muted-foreground">
          Grafikqualität und Lenkung bleiben auf diesem Gerät, damit sie zu Leistung und Eingabe
          passen.
        </p>
      )}
      {available && sync === "conflict" && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="min-h-11 rounded-xl border border-border px-3 text-xs"
            onClick={() => setConflictError(!chooseLocal())}
          >
            Lokale Hilfen übernehmen
          </button>
          <button
            type="button"
            className="min-h-11 rounded-xl border border-border px-3 text-xs"
            onClick={() => setConflictError(!chooseCloud())}
          >
            Hilfen aus Konto laden
          </button>
        </div>
      )}
      {available && hasBackup && sync !== "pending" && (
        <button
          type="button"
          className="min-h-11 rounded-xl border border-border px-3 text-xs"
          onClick={() => setConflictError(!restoreBackup())}
        >
          Vorherige Hilfen wiederherstellen
        </button>
      )}
      {conflictError && (
        <p role="alert" className="text-xs text-destructive">
          Einstellungen konnten nicht sicher übernommen werden.
        </p>
      )}
    </section>
  );
}
