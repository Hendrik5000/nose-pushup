/**
 * Alo 1.229: Fokus-Modus-Karte für die Alo-Workspace-Übersicht.
 * Ehrlicher 25-Minuten-Timer, gerätelokal — keine Sperren, keine Magie:
 * die Karte zeigt nur Restzeit an und bleibt sonst passiv.
 */
import { useEffect, useState } from "react";
import { Timer, X } from "lucide-react";
import {
  FOCUS_MINUTES,
  focusExpired,
  focusRemainingMs,
  formatFocusRemaining,
  startFocus,
  stopFocus,
  type FocusState,
} from "@/lib/focus-mode";
import { readLocal, writeLocal } from "@/lib/local-store";

export function FocusModeCard() {
  const [focus, setFocus] = useState<FocusState>(() =>
    readLocal<FocusState>("focus", { endsAt: null }),
  );
  const [now, setNow] = useState(() => Date.now());

  const active = focus.endsAt !== null;

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);

  const start = () => {
    const next = startFocus();
    writeLocal("focus", next);
    setFocus(next);
    setNow(Date.now());
  };

  const stop = () => {
    const next = stopFocus();
    writeLocal("focus", next);
    setFocus(next);
  };

  const expired = focusExpired(focus, now);
  const remaining = formatFocusRemaining(focusRemainingMs(focus, now));

  return (
    <section className="alo-card space-y-2" aria-label="Fokus-Modus">
      <h3 className="flex items-center gap-2 font-semibold">
        <Timer aria-hidden="true" className="h-4 w-4 text-primary" /> Fokus-Modus
      </h3>
      {!active && (
        <p className="text-xs text-muted-foreground">
          {FOCUS_MINUTES} Minuten ohne Ablenkung — Alo zählt nur mit, solange die App geöffnet ist.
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
      {!active ? (
        <button type="button" className="alo-btn-primary w-full" onClick={start}>
          Fokus starten ({FOCUS_MINUTES} Min.)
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
    </section>
  );
}
