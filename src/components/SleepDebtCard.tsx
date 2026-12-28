import { EmojiIcon } from "@/components/alo/EmojiIcon";
import { SleepWeekChart } from "@/components/health/SleepWeekChart";
import { sleepDebtHours } from "@/lib/extra-features";
import { formatDecimal } from "@/lib/format-number";
import type { LogStore } from "@/lib/sleep-log";

export function SleepDebtCard({
  sleepMinutes,
  nights,
}: {
  sleepMinutes: number[];
  /** The same nights by day, for the chart below the sum. */
  nights?: LogStore;
}) {
  const measured = sleepMinutes.filter((minutes) => Number.isFinite(minutes) && minutes > 0);
  const hasData = measured.length > 0;
  const debt = sleepDebtHours(measured);
  const ok = debt < 2;

  return (
    <section className="mt-4 rounded-3xl border border-border bg-card/60 p-4 backdrop-blur">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs text-muted-foreground">Schlafschuld</div>
          <div className="mt-1 text-xl font-semibold tabular-nums">
            {hasData ? `${formatDecimal(debt)} h` : "Noch keine Schlafdaten"}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {!hasData
              ? "Erfasse oder synchronisiere deinen Schlaf für eine Einschätzung."
              : ok
                ? "Im grünen Bereich (Ziel 8 h/Nacht)."
                : "Aufholen mit einer längeren Nacht oder Power-Nap."}
          </p>
          {hasData && (
            <p className="mt-1 text-xs text-muted-foreground">
              Basis: {measured.length} erfasste Nächte · fehlende Nächte nicht bewertet.
            </p>
          )}
        </div>
        <EmojiIcon value="😴" className="h-7 w-7 text-muted-foreground" />
      </div>
      {hasData && nights && <SleepWeekChart sleepLog={nights} source="account" />}
    </section>
  );
}
