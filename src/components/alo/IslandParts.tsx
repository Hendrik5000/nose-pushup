import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { feedbackTap } from "@/lib/feedback";
import { islandClock, islandPart, type IslandItem } from "@/lib/island";
import { islandAction } from "@/lib/island-actions";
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
  return <time>{islandClock({ at, down }, now)}</time>;
}

/** The sign of an activity. The ring shows real progress, or turns while Mira really works. */
export function IslandSign({ item }: { item: IslandItem }) {
  const Icon = ISLAND_ICONS[item.kind];
  const part = islandPart(item, useSeconds(Boolean(item.clock?.all)));
  const busy = (item.kind === "agent" || item.kind === "code") && item.label.endsWith("arbeitet");
  return (
    <span className="alo-island-sign" data-busy={busy || undefined} aria-hidden="true">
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
        const action = islandAction(item, userId);
        return (
          <li key={item.id} data-kind={item.kind}>
            <button type="button" onClick={() => go(item)}>
              <IslandSign item={item} />
              <span>
                <strong>{item.label}</strong>
                <small>{item.detail}</small>
              </span>
              {item.clock ? <IslandClock {...item.clock} /> : <ChevronRight aria-hidden="true" />}
            </button>
            {action && (
              <button
                type="button"
                className="alo-running-action"
                onClick={() => {
                  feedbackTap();
                  action.run();
                }}
              >
                {action.label}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
