import { useState } from "react";
import { ChevronRight, Gauge, Route } from "lucide-react";
import { averagePace, formatPace, formatRunTime, runBests, type RunSummary } from "@/lib/run-track";
import { formatDecimal } from "@/lib/format-number";

const FIRST = 8;
const MORE = 20;

/** Heute, Gestern, Mo. 22. Dez. or, from another year, 22. Dez. 2025. */
export function runDay(value: string, now = new Date()) {
  const date = new Date(value);
  const midnight = (at: Date) => new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
  const days = Math.round((midnight(now) - midnight(date)) / 86_400_000);
  if (days === 0) return "Heute";
  if (days === 1) return "Gestern";
  return date.toLocaleDateString("de-DE", {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() === now.getFullYear() ? { weekday: "short" } : { year: "numeric" }),
  });
}
export const runClock = (value: string) =>
  `${new Date(value).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr`;

/** Longest and fastest run. With a single run there is nothing to compare. */
export function RunBestList({
  runs,
  onOpen,
}: {
  runs: RunSummary[];
  onOpen: (run: RunSummary) => void;
}) {
  if (runs.length < 2) return null;
  const { farthest, fastest } = runBests(runs);
  const bests = [
    farthest && {
      run: farthest,
      name: "Weiteste Strecke",
      value: formatDecimal(farthest.distance_m / 1000, 2),
      unit: "km",
      Icon: Route,
    },
    fastest && {
      run: fastest,
      name: "Bestes Tempo",
      value: formatPace(averagePace(fastest)),
      unit: "/km",
      Icon: Gauge,
    },
  ].filter((best) => best !== null);
  return (
    <section aria-labelledby="alo-run-bests-title">
      <h2 id="alo-run-bests-title">Bestwerte</h2>
      <div className="alo-run-bests">
        {bests.map(({ run, name, value, unit, Icon }) => (
          <button type="button" key={name} onClick={() => onOpen(run)}>
            <Icon aria-hidden="true" />
            <span>{name}</span>
            <strong>
              {value} <small>{unit}</small>
            </strong>
            <span>{runDay(run.created_at)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function RunList({
  runs,
  onOpen,
}: {
  runs: RunSummary[];
  onOpen: (run: RunSummary) => void;
}) {
  const [shown, setShown] = useState(FIRST);
  const farthest = Math.max(...runs.map((run) => run.distance_m), 1);
  return (
    <>
      <ul data-rise className="alo-run-list">
        {runs.slice(0, shown).map((run) => (
          <li key={run.id}>
            <button type="button" onClick={() => onOpen(run)}>
              <span>
                <strong>{formatDecimal(run.distance_m / 1000, 2)} km</strong>
                <small>
                  {runDay(run.created_at)}, {runClock(run.created_at)}
                </small>
              </span>
              <span>
                <strong>{formatRunTime(run.duration_ms)}</strong>
                <small>{formatPace(averagePace(run))} /km</small>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
              <i
                aria-hidden="true"
                style={{ inlineSize: `${(run.distance_m / farthest) * 100}%` }}
              />
            </button>
          </li>
        ))}
      </ul>
      {runs.length > shown && (
        <button
          type="button"
          className="alo-run-more"
          onClick={() => setShown((value) => value + MORE)}
        >
          Weitere Läufe anzeigen
        </button>
      )}
    </>
  );
}
