/**
 * Alo 1.229: Fokus-Modus-Karte für die Alo-Workspace-Übersicht.
 * Konfigurierbarer gerätelokaler Timer mit freiwilligen Schnellzugriffen
 * und einem Filter in der Tagesübersicht; kein systemweiter App-Blocker.
 */
import { useEffect, useRef, useState } from "react";
import { Timer, X } from "lucide-react";
import { Link } from "@tanstack/react-router";
import {
  FOCUS_DURATIONS,
  FOCUS_APPS,
  configureFocus,
  focusOptions,
  shouldFilterFocusDistractions,
  type FocusDuration,
  type FocusOptions,
  focusExpired,
  focusRemainingMs,
  formatFocusRemaining,
  normalizeFocusState,
  startFocus,
  stopFocus,
  type FocusState,
} from "@/lib/focus-mode";
import { ISLAND_CHANGED } from "@/lib/island-events";
import { hasLegacyFocus, readLocal, writeLocal } from "@/lib/local-store";

import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";

export function FocusModeCard({
  onFilterChange,
  onNavigate,
}: { onFilterChange?: (active: boolean) => void; onNavigate?: () => void } = {}) {
  const ownerEpoch = useRef(getAloOwnerEpoch()).current;
  const [message, setMessage] = useState("");
  const [focus, setFocus] = useState<FocusState>(() =>
    normalizeFocusState(readLocal<FocusState>("focus", { endsAt: null })),
  );
  const [now, setNow] = useState(() => Date.now());

  const sameAccount = !!getAloOwner() && ownerEpoch === getAloOwnerEpoch();
  const active = sameAccount && focus.endsAt !== null;
  const expired = active && focusExpired(focus, now);
  const remaining = formatFocusRemaining(focusRemainingMs(focus, now));
  const options = focusOptions(focus);
  const filtered = sameAccount && shouldFilterFocusDistractions(focus, now);
  useEffect(() => {
    onFilterChange?.(filtered);
  }, [filtered, onFilterChange]);

  useEffect(() => {
    // Ended or taken back on the island.
    const look = () => {
      setFocus(normalizeFocusState(readLocal<FocusState>("focus", { endsAt: null })));
      setNow(Date.now());
    };
    window.addEventListener(ISLAND_CHANGED, look);
    return () => window.removeEventListener(ISLAND_CHANGED, look);
  }, []);

  const configure = (patch: Partial<FocusOptions>) => {
    if (!sameAccount || ownerEpoch !== getAloOwnerEpoch() || (active && !expired)) return;
    const next = configureFocus({ ...options, ...patch });
    if (!next.options || !writeLocal("focus", next)) {
      setMessage("Fokus-Einstellungen konnten nicht gespeichert werden.");
      return;
    }
    setMessage("");
    setFocus(next);
  };

  useEffect(() => {
    if (!active || expired) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active, expired]);

  const start = () => {
    const next = startFocus(Date.now(), options);
    if (!sameAccount || ownerEpoch !== getAloOwnerEpoch() || !writeLocal("focus", next)) {
      setMessage("Fokus konnte nicht gespeichert werden. Der bisherige Stand bleibt erhalten.");
      return;
    }
    setMessage("");
    setFocus(next);
    setNow(Date.now());
  };

  const stop = () => {
    const next = stopFocus(focus);
    if (!sameAccount || ownerEpoch !== getAloOwnerEpoch() || !writeLocal("focus", next)) {
      setMessage("Fokus konnte nicht gespeichert werden. Der bisherige Stand bleibt erhalten.");
      return;
    }
    setMessage("");
    setFocus(next);
  };

  return (
    <section className="alo-card space-y-2" aria-label="Fokus-Modus">
      <h3 className="flex items-center gap-2 font-semibold">
        <Timer aria-hidden="true" className="h-4 w-4 text-primary" /> Fokus-Modus
      </h3>
      {!active && (
        <p className="text-xs text-muted-foreground">
          {options.duration} Minuten Fokus. Die Zeit läuft auch weiter, wenn Alo geschlossen ist. Du
          bestimmst die Schnellzugriffe und den Filter innerhalb der Tagesübersicht; kein
          systemweiter App-Blocker.
        </p>
      )}
      {hasLegacyFocus() && sameAccount && !active && (
        <p className="text-xs text-muted-foreground">
          Ein alter geräteweiter Fokus-Timer wird nicht übernommen.
        </p>
      )}
      {active && !expired && (
        <p className="text-2xl font-bold tabular-nums" role="timer" aria-label="Fokus-Restzeit">
          {remaining}
          <progress
            className="ws-time"
            aria-label="Verbleibende Fokuszeit"
            value={focusRemainingMs(focus, now)}
            max={options.duration * 60000}
          />
        </p>
      )}
      {active && expired && (
        <p role="status" className="text-sm font-semibold text-primary">
          Fokus-Zeit ist um. Gut gemacht.
        </p>
      )}
      {(!active || expired) && (
        <details className="space-y-2">
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">
            Fokus einstellen
          </summary>
          <label className="flex items-center justify-between gap-2 text-sm">
            Dauer
            <select
              className="min-h-11 rounded-xl border border-border bg-background px-2"
              value={options.duration}
              disabled={!sameAccount}
              onChange={(event) =>
                configure({ duration: Number(event.target.value) as FocusDuration })
              }
            >
              {FOCUS_DURATIONS.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes} Minuten
                </option>
              ))}
            </select>
          </label>
          <fieldset className="flex flex-wrap gap-2">
            <legend className="pb-1 text-sm">Erlaubte Schnellzugriffe im Fokus</legend>
            {FOCUS_APPS.map((app) => (
              <button
                type="button"
                key={app.id}
                disabled={!sameAccount}
                aria-pressed={options.allowedApps.includes(app.id)}
                className={`min-h-11 rounded-full border px-3 text-xs font-medium ${options.allowedApps.includes(app.id) ? "border-foreground bg-foreground text-background" : "border-border text-foreground"}`}
                onClick={() =>
                  configure({
                    allowedApps: options.allowedApps.includes(app.id)
                      ? options.allowedApps.filter((id) => id !== app.id)
                      : [...options.allowedApps, app.id],
                  })
                }
              >
                {app.label}
              </button>
            ))}
          </fieldset>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={options.filterDistractions}
              disabled={!sameAccount}
              onChange={(event) => configure({ filterDistractions: event.target.checked })}
            />
            Wichtige Chat-Vorschau während Fokus ausblenden
          </label>
        </details>
      )}
      {active && !expired && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            {filtered ? "Chat-Vorschau ausgeblendet." : "Chat-Vorschau bleibt sichtbar."} Keine
            systemweite Sperre.
          </p>
          {options.allowedApps.length > 0 && (
            <nav aria-label="Erlaubte Schnellzugriffe im Fokus" className="flex flex-wrap gap-2">
              {FOCUS_APPS.filter((app) => options.allowedApps.includes(app.id)).map((app) => (
                <Link
                  key={app.id}
                  to={app.to}
                  onClick={onNavigate}
                  className="inline-flex min-h-11 items-center rounded-full border border-border px-3 text-sm"
                >
                  {app.label}
                </Link>
              ))}
            </nav>
          )}
        </div>
      )}
      {!active || expired ? (
        <button
          type="button"
          className="alo-btn-primary w-full"
          onClick={start}
          disabled={!sameAccount}
        >
          {expired ? "Neu starten" : "Fokus starten"} ({options.duration} Min.)
        </button>
      ) : (
        <button
          type="button"
          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border px-3 text-xs font-semibold text-muted-foreground"
          onClick={stop}
        >
          <X aria-hidden="true" className="h-3.5 w-3.5" /> Fokus beenden
        </button>
      )}
      {message && (
        <p role="status" className="text-xs text-muted-foreground">
          {message}
        </p>
      )}
    </section>
  );
}
