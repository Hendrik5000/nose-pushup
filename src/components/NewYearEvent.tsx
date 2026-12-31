import { useEffect, useState } from "react";
import {
  NEW_YEAR_START,
  NEW_YEAR_MIDNIGHT,
  NEW_YEAR_END,
  newYearEvent,
} from "@/lib/new-year-event";

/** A small, dismissible event on Mira's home screen. No accounts, points or requests. */
export function NewYearEvent() {
  const [event, setEvent] = useState<ReturnType<typeof newYearEvent>>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    function tick() {
      const now = Date.now();
      setEvent(newYearEvent(now));
      if (now < NEW_YEAR_START) {
        const delay = NEW_YEAR_START - now;
        if (delay <= 86400000) timer = setTimeout(tick, delay);
      } else if (now < NEW_YEAR_MIDNIGHT) {
        timer = setTimeout(tick, 1000 - (now % 1000));
      } else if (now < NEW_YEAR_END) {
        timer = setTimeout(tick, NEW_YEAR_END - now);
      }
    }
    tick();
    return () => clearTimeout(timer);
  }, []);

  if (!event || dismissed === event.phase) return null;
  const celebrating = event.phase === "new-year";
  return (
    <aside
      aria-label="Alo Silvester 2027"
      className="pointer-events-none fixed inset-x-3 top-[calc(env(safe-area-inset-top,0px)+72px)] z-30 mx-auto max-w-sm overflow-hidden rounded-2xl border border-amber-400/40 bg-background text-foreground shadow-xl"
    >
      <div className="flex items-center gap-3 px-3 py-2">
        <span aria-hidden="true" className="text-2xl motion-safe:animate-[bounce_1s_ease-in-out_2]">
          🎆
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-foreground">Alo · Silvester</p>
          <p role="status" className="text-sm font-semibold">
            {celebrating ? "Frohes neues Jahr!" : "Gemeinsam ins neue Jahr"}
          </p>
        </div>
        <span className="text-xl font-bold tabular-nums text-foreground">
          <span className="sr-only">{celebrating ? "Jahr " : "Countdown bis Mitternacht: "}</span>
          {event.countdown}
        </span>
        <button
          type="button"
          className="pointer-events-auto min-h-11 shrink-0 rounded-lg px-2 text-lg text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-amber-300"
          aria-label="Silvester-Hinweis schließen"
          onClick={() => setDismissed(event.phase)}
        >
          ×
        </button>
      </div>
      {celebrating && (
        <p className="border-t border-amber-400/20 bg-gradient-to-r from-amber-500/10 via-fuchsia-500/15 to-indigo-500/10 px-3 py-2 text-center text-xs text-foreground">
          Schön, dass du mit Alo ins Jahr 2027 startest! ✨
        </p>
      )}
    </aside>
  );
}
