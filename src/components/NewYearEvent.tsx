import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useSeasonClock } from "@/hooks/use-season-events";
import { seasonAt, seasonCountdown, seasonRange } from "@/lib/season-events";

/** The existing Alo home hint now follows the recurring event calendar. */
export function NewYearEvent() {
  const now = useSeasonClock();
  const [dismissed, setDismissed] = useState<string | null>(null);
  const event = now === null ? null : seasonAt(now);
  if (!event || now === null) return null;
  const celebrating = event.id === "new-year" && now >= (event.midnight ?? Infinity);
  const phaseKey = event.key + (celebrating ? "-celebrating" : "");
  if (dismissed === phaseKey) return null;
  const subtitle =
    event.id === "new-year"
      ? celebrating
        ? "Frohes neues Jahr!"
        : "Gemeinsam ins neue Jahr"
      : event.id === "easter"
        ? "Finde die versteckten Ostereier"
        : "Entdecke den Adventskalender";
  return (
    <aside
      aria-label={`Alo ${event.title}`}
      className="pointer-events-none fixed inset-x-3 top-[calc(env(safe-area-inset-top,0px)+72px)] z-30 mx-auto max-w-sm overflow-hidden rounded-2xl border border-amber-400/40 bg-background text-foreground shadow-xl"
    >
      <div className="flex items-center gap-3 px-3 py-2">
        <span aria-hidden="true" className="text-2xl motion-safe:animate-[bounce_1s_ease-in-out_2]">
          {event.emoji}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-foreground">Alo · {event.title}</p>
          <p role="status" className="text-sm font-semibold">
            {subtitle}
          </p>
        </div>
        {event.id === "new-year" && (
          <span className="text-xl font-bold tabular-nums text-foreground">
            <span className="sr-only">{celebrating ? "Jahr " : "Countdown bis Mitternacht: "}</span>
            {seasonCountdown(now, event)}
          </span>
        )}
        <button
          type="button"
          className="pointer-events-auto min-h-11 shrink-0 rounded-lg px-2 text-lg text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-amber-300"
          aria-label={
            event.id === "new-year" ? "Silvester-Hinweis schließen" : "Event-Hinweis schließen"
          }
          onClick={() => setDismissed(phaseKey)}
        >
          ×
        </button>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-amber-400/20 bg-gradient-to-r from-amber-500/10 via-fuchsia-500/15 to-indigo-500/10 px-3 py-1 text-xs text-foreground">
        <span>
          {celebrating ? "Schön, dass du mit Alo ins neue Jahr startest! ✨" : seasonRange(event)}
        </span>
        <Link
          to="/season"
          className="pointer-events-auto flex min-h-11 shrink-0 items-center rounded-lg px-2 font-semibold underline"
        >
          Zum Event
        </Link>
      </div>
    </aside>
  );
}
