import { useState, useSyncExternalStore } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useSeasonClock } from "@/hooks/use-season-events";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { seasonAt, seasonCountdown, seasonRange, upcomingSeasons } from "@/lib/season-events";
import { SeasonActivities } from "./SeasonActivities";

export function SeasonEventsPanel() {
  const now = useSeasonClock();
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, () => -1);
  const owner = epoch < 0 ? null : getAloOwner();
  const [opened, setOpened] = useState<string | null>(null);
  if (now === null) return null;
  const event = seasonAt(now);
  const next = upcomingSeasons(now);
  const dialogKey = event && owner ? `${event.key}:${owner}:${epoch}` : null;
  const playing = dialogKey !== null && opened === dialogKey;
  return (
    <section id="seasonal-events" aria-label="Alo-Events" className="mt-4 space-y-3">
      <h2 className="px-1 text-lg font-bold">Alo-Events</h2>
      {event ? (
        <div className="overflow-hidden rounded-3xl border border-border bg-card text-foreground">
          <div className="bg-gradient-to-br from-amber-500/10 via-transparent to-fuchsia-500/10 p-4">
            <div className="flex items-center gap-3">
              <span className="text-4xl" aria-hidden="true">
                {event.emoji}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-muted-foreground">
                  Jetzt aktiv · {seasonRange(event)}
                </p>
                <h3 className="text-xl font-bold">{event.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {event.id === "easter"
                    ? "Sammle sechs versteckte Eier."
                    : event.id === "christmas"
                      ? "24 Türchen mit kleinen Tagesideen."
                      : now >= (event.midnight ?? Infinity)
                        ? "Neujahrsquiz und Feuerwerk."
                        : `Countdown: ${seasonCountdown(now, event)}`}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={!dialogKey}
              onClick={() => setOpened(dialogKey)}
              className="mt-3 min-h-11 w-full rounded-xl bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-50"
            >
              Event spielen
            </button>
          </div>
        </div>
      ) : (
        <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
          Momentan läuft kein Feiertags-Event. Das nächste steht schon im Kalender.
        </p>
      )}
      <details className="alo-fold rounded-xl border border-border bg-card/40 p-3">
        <summary className="cursor-pointer font-semibold">Event-Kalender</summary>
        <ul className="mt-2 space-y-2">
          {next.map((item) => (
            <li
              key={item.key}
              className="flex items-center gap-3 rounded-lg bg-muted/50 p-2 text-sm"
            >
              <span aria-hidden="true" className="text-xl">
                {item.emoji}
              </span>
              <div className="flex-1">
                <p className="font-semibold">{item.title}</p>
                <p className="text-xs text-muted-foreground">{seasonRange(item)}</p>
              </div>
            </li>
          ))}
        </ul>
      </details>
      {event && (
        <Dialog open={playing} onOpenChange={(open) => setOpened(open ? dialogKey : null)}>
          <DialogContent className="max-h-[85dvh] w-[calc(100%-1rem)] overflow-y-auto rounded-2xl p-4">
            <DialogTitle>
              {event.emoji} {event.title}
            </DialogTitle>
            <DialogDescription>{seasonRange(event)} · Berliner Ortszeit</DialogDescription>
            {playing && (
              <SeasonActivities
                key={dialogKey}
                event={event}
                now={now}
                owner={owner}
                epoch={epoch}
              />
            )}
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}
