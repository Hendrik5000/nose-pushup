import { useMemo, useState } from "react";
import { formatRunTime, runWeeks, type RunSummary, type RunWeek } from "@/lib/run-track";
import { formatDecimal } from "@/lib/format-number";

const day = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short" });
function weekName({ start }: RunWeek, ago: number) {
  if (ago === 0) return "Diese Woche";
  if (ago === 1) return "Letzte Woche";
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  return `${day.format(start)} bis ${day.format(end)}`;
}
const count = (runs: number) => (runs === 1 ? "1 Lauf" : `${runs} Läufe`);

/** Kilometres of the last eight weeks. Tapping or pointing at a bar shows that week in numbers. */
export function RunWeeks({ runs }: { runs: RunSummary[] }) {
  const weeks = useMemo(() => runWeeks(runs), [runs]);
  const [picked, setPicked] = useState(weeks.length - 1);
  const [pointed, setPointed] = useState<number | null>(null);
  const shown = pointed ?? picked;
  const week = weeks[shown];
  const most = Math.max(...weeks.map(({ metres }) => metres), 1);
  return (
    <section className="alo-run-weeks" aria-labelledby="alo-run-weeks-title">
      <h2 id="alo-run-weeks-title" className="sr-only">
        Deine letzten acht Wochen
      </h2>
      <div className="alo-run-week-now" aria-live="polite">
        <p>{weekName(week, weeks.length - 1 - shown)}</p>
        <p>
          <strong>{formatDecimal(week.metres / 1000, 1)}</strong> km
        </p>
        <p>{week.runs ? `${count(week.runs)} · ${formatRunTime(week.ms)}` : "Kein Lauf"}</p>
      </div>
      <div className="alo-run-week-bars" role="group" aria-label="Kilometer pro Woche">
        {weeks.map((entry, index) => {
          const name = weekName(entry, weeks.length - 1 - index);
          return (
            <button
              type="button"
              key={entry.start.getTime()}
              aria-pressed={index === picked}
              data-shown={index === shown || undefined}
              aria-label={`${name}: ${formatDecimal(entry.metres / 1000, 1)} Kilometer, ${count(entry.runs)}`}
              onClick={() => setPicked(index)}
              onPointerEnter={(event) => event.pointerType === "mouse" && setPointed(index)}
              onPointerLeave={() => setPointed(null)}
            >
              <i style={{ height: `${(entry.metres / most) * 100}%` }} />
            </button>
          );
        })}
      </div>
    </section>
  );
}
