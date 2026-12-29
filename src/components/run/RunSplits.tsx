import { formatPace, type RunSplit } from "@/lib/run-track";
import { formatDecimal } from "@/lib/format-number";

/** Pace of every kilometre. The longer the bar, the faster. */
export function RunSplits({ splits }: { splits: RunSplit[] }) {
  if (!splits.length) return null;
  const fastest = Math.min(...splits.map((split) => split.pace));
  const whole = splits.filter((split) => split.metres === 1000);
  const best = whole.length > 1 ? Math.min(...whole.map((split) => split.pace)) : null;
  return (
    <section className="alo-run-splits">
      <h3>Kilometerzeiten</h3>
      <ol>
        {splits.map((split) => {
          const top = split.metres === 1000 && split.pace === best;
          const name =
            split.metres === 1000
              ? `${split.km}`
              : formatDecimal(split.km - 1 + split.metres / 1000, 1);
          return (
            <li key={split.km} data-best={top || undefined}>
              <span className="alo-run-split-km">
                <span className="sr-only">Kilometer </span>
                {name}
              </span>
              <span className="alo-run-split-bar" aria-hidden="true">
                <i style={{ width: `${(fastest / split.pace) * 100}%` }} />
              </span>
              <span className="alo-run-split-time">
                {formatPace(split.pace)}
                <span className="sr-only"> Minuten pro Kilometer</span>
                {top && <small>am schnellsten</small>}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
