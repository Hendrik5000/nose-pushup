/**
 * Alo 1.229: Fokus-Modus-Karte für die Alo-Workspace-Übersicht.
 * Ehrlicher 25-Minuten-Timer, gerätelokal — keine Sperren, keine Magie:
 * die Karte zeigt nur Restzeit an und bleibt sonst passiv.
 */
import { useEffect, useRef, useState } from "react";
import { Timer, X } from "lucide-react";
import {
  FOCUS_MINUTES,
  focusExpired,
  focusRemainingMs,
  formatFocusRemaining,
  normalizeFocusState,
  startFocus,
  stopFocus,
  type FocusState,
} from "@/lib/focus-mode";
import { hasLegacyFocus, readLocal, writeLocal } from "@/lib/local-store";

import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";

export function FocusModeCard() {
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

  useEffect(() => {
    if (!active || expired) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active, expired]);

  const start = () => {
    const next = startFocus();
    if (!sameAccount || ownerEpoch !== getAloOwnerEpoch() || !writeLocal("focus", next)) {
      setMessage("Fokus konnte nicht gespeichert werden. Der bisherige Stand bleibt erhalten.");
      return;
    }
    setMessage("");
    setFocus(next);
    setNow(Date.now());
  };

  const stop = () => {
    const next = stopFocus();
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
          {FOCUS_MINUTES} Minuten ohne Ablenkung. Die Zeit läuft auch weiter, wenn Alo geschlossen
          ist. Kein App-Blocker.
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
            max={FOCUS_MINUTES * 60000}
          />
        </p>
      )}
      {active && expired && (
        <p role="status" className="text-sm font-semibold text-primary">
          Fokus-Zeit ist um. Gut gemacht.
        </p>
      )}
      {!active || expired ? (
        <button
          type="button"
          className="alo-btn-primary w-full"
          onClick={start}
          disabled={!sameAccount}
        >
          {expired ? "Neu starten" : "Fokus starten"} ({FOCUS_MINUTES} Min.)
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
