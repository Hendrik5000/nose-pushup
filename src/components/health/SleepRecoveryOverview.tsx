import { buildSleepRecoveryOverview } from "@/lib/sleep-recovery-overview";
import { QUALITY_LABELS, type LogStore } from "@/lib/sleep-log";

function valueLabel(value: number | null, unit: string) {
  return value === null
    ? "Keine Angabe"
    : value.toLocaleString("de-DE", { maximumFractionDigits: 2 }) + unit;
}

export function SleepRecoveryOverview({ sleepLog, now }: { sleepLog: LogStore; now?: Date }) {
  const overview = buildSleepRecoveryOverview(sleepLog, now);
  return (
    <section
      className="mt-4 border-t border-border pt-3"
      aria-label="Schlaf und subjektive Erholung"
    >
      <div className="flex items-start justify-between gap-2">
        <h4 className="text-sm font-semibold">Schlaf &amp; Erholung</h4>
        <span className="text-xs text-muted-foreground">7 Tage</span>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <dt className="text-xs text-muted-foreground">Ø Schlafdauer</dt>
          <dd className="mt-1 break-words text-base font-semibold">
            {valueLabel(overview.averageHours, " h")}
          </dd>
          <dd className="text-xs text-muted-foreground">{overview.durationCount} von 7 Tagen</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-muted-foreground">Ø Schlafqualität</dt>
          <dd className="mt-1 break-words text-base font-semibold">
            {valueLabel(overview.averageQuality, " / 5")}
          </dd>
          <dd className="text-xs text-muted-foreground">{overview.qualityCount} von 7 Tagen</dd>
        </div>
      </dl>
      <details className="mt-3">
        <summary className="cursor-pointer rounded-lg py-2 text-sm font-medium">
          Messwerte und Berechnung
        </summary>
        <ul className="divide-y divide-border text-xs">
          {overview.days.map((day) => (
            <li className="grid grid-cols-2 gap-x-2 gap-y-1 py-2" key={day.date}>
              <span className="col-span-2 font-medium">{day.fullLabel}</span>
              <span className="text-muted-foreground">{valueLabel(day.hours, " h")}</span>
              <span className="text-right text-muted-foreground">
                {day.quality === null ? "Keine Bewertung" : QUALITY_LABELS[day.quality]}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">
          Quelle: deine manuellen Einträge auf diesem Gerät. Die Durchschnitte verwenden nur
          vorhandene Werte; 0 Stunden zählen als Eintrag. Qualität ist deine eigene Bewertung von 1
          bis 5, kein medizinischer Messwert oder Erholungs-Score.
        </p>
      </details>
    </section>
  );
}
