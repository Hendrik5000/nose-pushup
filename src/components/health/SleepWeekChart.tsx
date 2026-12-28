import type { CSSProperties } from "react";
import { buildSleepWeek, sleepChartScale, type LogStore } from "@/lib/sleep-log";

function hoursText(hours: number) {
  return hours.toLocaleString("de-DE", { maximumFractionDigits: 2 }) + " h";
}

export function SleepWeekChart({
  sleepLog,
  now,
  source = "manual",
}: {
  sleepLog: LogStore;
  now?: Date;
  /** Where the nights come from: written down on this device, or the account's health values. */
  source?: "manual" | "account";
}) {
  const manual = source === "manual";
  const days = buildSleepWeek(sleepLog, now);
  const measured = days.filter((day) => day.hours !== null);
  const scale = sleepChartScale(days);
  if (measured.length === 0)
    return (
      <p className="sleep-week-empty text-xs text-muted-foreground">
        Keine Schlafdauer erfasst. Die Grafik erscheint, sobald du eine Dauer einträgst.
      </p>
    );
  return (
    <figure
      className="sleep-week-chart"
      aria-label={
        manual
          ? "Manuell erfasste Schlafdauer der letzten sieben Tage"
          : "Schlafdauer der letzten sieben Tage"
      }
    >
      <figcaption className="sleep-week-caption">
        <span>Schlafdauer</span>
        <span>
          {measured.length} von 7 Tagen · Skala 0–{scale} h
        </span>
      </figcaption>
      <ol className="sleep-week-bars">
        {days.map((day, index) => (
          <li
            key={day.date}
            aria-label={`${day.fullLabel}: ${day.hours === null ? "Keine Dauer eingetragen" : hoursText(day.hours)}`}
          >
            <span className="sleep-week-value">
              {day.hours === null ? "—" : hoursText(day.hours)}
            </span>
            <span className="sleep-week-track" aria-hidden="true">
              {day.hours === null ? (
                <span className="sleep-week-missing" />
              ) : (
                <span
                  className="sleep-week-bar"
                  data-grow
                  data-zero={day.hours === 0 ? "true" : undefined}
                  style={
                    { height: `${(day.hours / scale) * 100}%`, "--order": index } as CSSProperties
                  }
                />
              )}
            </span>
            <span className="sleep-week-day">{day.label}</span>
          </li>
        ))}
      </ol>
      <p className="sleep-week-note">
        {manual ? "Nur manuell gespeicherte Werte. " : ""}— = keine Dauer eingetragen.
      </p>
    </figure>
  );
}
