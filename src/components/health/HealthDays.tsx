import { useState, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getStepsGoal } from "@/lib/extra-features";
import { feedbackTap } from "@/lib/feedback";
import {
  HEALTH_MEASURES,
  healthDayText,
  healthGoal,
  healthSource,
  healthWeek,
  healthWeeksBack,
  type HealthDayEntry,
  type HealthMeasure,
} from "@/lib/health-days";
import { averageMeasuredHealthValue } from "@/lib/health-glance";
import { localDateKey } from "@/lib/training-dates";
import "./health-days.css";

const MEASURES = Object.keys(HEALTH_MEASURES) as HealthMeasure[];
const say = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${day}T12:00:00`).toLocaleDateString("de-DE", options);
const LONG = { weekday: "long", day: "numeric", month: "long" } as const;
const SHORT = { day: "numeric", month: "short" } as const;

/** Past days as seven bars one can touch, week by week, and all of them as a list. */
export function HealthDays({ entries }: { entries: HealthDayEntry[] }) {
  const today = localDateKey(new Date());
  const [measure, setMeasure] = useState<HealthMeasure>("steps");
  const [back, setBack] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [listed, setListed] = useState(false);

  const { of, text, unit } = HEALTH_MEASURES[measure];
  const week = healthWeek(entries, today, back);
  const values = week.map(({ entry }) => (entry ? of(entry) : 0));
  const { average, count } = averageMeasuredHealthValue(values);
  const goal = healthGoal(measure, getStepsGoal());
  const top = Math.max(goal ?? 0, ...values) || 1;
  const chosen =
    week.find(({ day }) => day === picked) ??
    [...week].reverse().find(({ entry }) => entry && of(entry) > 0) ??
    week[6];
  const value = chosen.entry ? of(chosen.entry) : 0;
  const go = (weeks: number) => {
    feedbackTap();
    setPicked(null);
    setBack(back + weeks);
  };

  return (
    <section className="health-days" data-measure={measure} aria-labelledby="health-days-title">
      <header>
        <div>
          <h2 id="health-days-title">Verlauf</h2>
          <p>
            {back === 0
              ? "Letzte 7 Tage"
              : `${say(week[0].day, SHORT)} bis ${say(week[6].day, SHORT)}`}
          </p>
        </div>
        <button
          type="button"
          aria-label="Eine Woche früher"
          disabled={back >= healthWeeksBack(entries, today)}
          onClick={() => go(1)}
        >
          <ChevronLeft aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Eine Woche später"
          disabled={back === 0}
          onClick={() => go(-1)}
        >
          <ChevronRight aria-hidden="true" />
        </button>
      </header>
      <div className="health-days-measures" role="group" aria-label="Was der Verlauf zeigt">
        {MEASURES.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === measure}
            onClick={() => setMeasure(id)}
          >
            {HEALTH_MEASURES[id].label}
          </button>
        ))}
      </div>
      <p className="health-days-chosen" aria-live="polite">
        <span>{say(chosen.day, LONG)}</span>
        <strong>{value > 0 ? `${text(value)} ${unit}` : "Nicht erfasst"}</strong>
        <small>{(chosen.entry && healthDayText(chosen.entry, measure)) || "\u00a0"}</small>
      </p>
      <div className="health-days-chart">
        {goal !== null && (
          <p style={{ "--at": goal / top } as CSSProperties}>
            <span>Ziel {text(goal)}</span>
          </p>
        )}
        <ul key={`${measure}:${back}`}>
          {week.map(({ day }, index) => (
            <li key={day}>
              <button
                type="button"
                aria-pressed={day === chosen.day}
                aria-label={`${say(day, LONG)}: ${values[index] > 0 ? `${text(values[index])} ${unit}` : "nicht erfasst"}`}
                onClick={() => {
                  feedbackTap();
                  setPicked(day);
                }}
              >
                <span>
                  {values[index] > 0 && (
                    <i style={{ "--share": values[index] / top, "--i": index } as CSSProperties} />
                  )}
                </span>
                {say(day, { weekday: "short" })}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <p className="health-days-average">
        {average === null
          ? "In dieser Woche ist dazu nichts erfasst."
          : `Im Schnitt ${text(average)} ${unit} an ${count} ${count === 1 ? "Tag" : "Tagen"}`}
      </p>
      <details className="alo-fold" onToggle={(event) => setListed(event.currentTarget.open)}>
        <summary>
          {entries.length === 1 ? "Den Tag als Liste" : `Alle ${entries.length} Tage als Liste`}
        </summary>
        {listed && (
          <ol aria-label="Gesundheitsverlauf nach Tagen">
            {entries.map((entry) => {
              const source = healthSource(entry.source);
              return (
                <li key={entry.day}>
                  <strong>
                    <time dateTime={entry.day}>
                      {say(entry.day, { weekday: "short", ...SHORT, year: "numeric" })}
                    </time>
                    {source && <small>{source}</small>}
                  </strong>
                  <span>{healthDayText(entry) || "Keine Werte erfasst"}</span>
                </li>
              );
            })}
          </ol>
        )}
      </details>
    </section>
  );
}
