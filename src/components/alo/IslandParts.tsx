import { useEffect, useState } from "react";
import { ChevronRight, Timer } from "lucide-react";
import { feedbackTap } from "@/lib/feedback";
import { islandClock, islandPart, type IslandItem } from "@/lib/island";
import { beginTimer, beginWatch, islandActions } from "@/lib/island-actions";
import { TIMER_MINUTES } from "@/lib/quick-timer";
import { ISLAND_ICONS } from "./island-icons";

function useSeconds(on: boolean) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [on]);
  return now;
}

/** Only the clock itself is drawn anew every second. */
export function IslandClock({ at, down }: { at: number; down: boolean }) {
  const now = useSeconds(true);
  // The last seconds are felt: the clock beats along.
  const soon = down && at - now <= 10_000 && at > now;
  return <time data-soon={soon || undefined}>{islandClock({ at, down }, now)}</time>;
}

/** The sign of an activity. The ring shows real progress, or turns while Mira really works. */
export function IslandSign({ item }: { item: IslandItem }) {
  const Icon = ISLAND_ICONS[item.kind];
  const part = islandPart(item, useSeconds(Boolean(item.clock?.all)));
  const busy = (item.kind === "agent" || item.kind === "code") && item.label.endsWith("arbeitet");
  return (
    <span
      className="alo-island-sign"
      data-busy={busy || undefined}
      data-over={item.over || undefined}
      aria-hidden="true"
    >
      {(part !== null || busy) && (
        <svg className="alo-island-ring" viewBox="0 0 36 36">
          <circle cx="18" cy="18" r="16" />
          <circle
            cx="18"
            cy="18"
            r="16"
            pathLength={1}
            strokeDasharray="1 1"
            strokeDashoffset={1 - (busy ? 0.28 : part!)}
          />
        </svg>
      )}
      <Icon />
    </span>
  );
}

/** Everything that goes on: a tap leads there, the button below it acts right here. */
export function IslandItems({
  items,
  userId,
  go,
}: {
  items: IslandItem[];
  userId: string;
  go: (item: IslandItem) => void;
}) {
  return (
    <ul className="alo-running">
      {items.map((item) => {
        const actions = islandActions(item, userId);
        const words = (
          <>
            <IslandSign item={item} />
            <span>
              <strong>{item.label}</strong>
              <small>{item.detail}</small>
            </span>
          </>
        );
        return (
          <li key={item.id} data-kind={item.kind}>
            {"here" in item.go ? (
              <div className="alo-running-row">
                {words}
                {item.clock && <IslandClock {...item.clock} />}
              </div>
            ) : (
              <button type="button" className="alo-running-row" onClick={() => go(item)}>
                {words}
                {item.clock ? <IslandClock {...item.clock} /> : <ChevronRight aria-hidden="true" />}
              </button>
            )}
            {actions.length > 0 && (
              <div className="alo-running-actions">
                {actions.map(({ label, run, opens }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      feedbackTap();
                      run();
                      if (opens) go(item);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Starts what is not running yet. */
export function IslandStarts({ items, userId }: { items: IslandItem[]; userId: string }) {
  const has = (kind: IslandItem["kind"]) => items.some((item) => item.kind === kind);
  const start = (run: () => void) => () => {
    feedbackTap();
    run();
  };
  if (has("timer") && has("watch")) return null;
  return (
    <div className="alo-island-starts">
      {!has("timer") && (
        <div role="group" aria-label="Timer starten">
          <span aria-hidden="true">Timer</span>
          {TIMER_MINUTES.map((minutes) => (
            <button
              key={minutes}
              type="button"
              aria-label={`${minutes} Min. Timer starten`}
              onClick={start(() => beginTimer(userId, minutes))}
            >
              {minutes}
              <small> Min.</small>
            </button>
          ))}
        </div>
      )}
      {!has("watch") && (
        <button type="button" onClick={start(() => beginWatch(userId))}>
          <Timer aria-hidden="true" />
          Stoppuhr starten
        </button>
      )}
    </div>
  );
}
