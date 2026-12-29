import { averagePace, formatPace, formatRunTime, kilometreSplits } from "@/lib/run-track";
import type { RunPoint, RunSummary } from "@/lib/run-track";
import { formatDecimal } from "@/lib/format-number";
import { RunRoute } from "./RunRoute";
import { RunSplits } from "./RunSplits";

/** Everything Alo knows about one run. */
export function RunReport({ run, path }: { run: RunSummary; path: RunPoint[] }) {
  const facts = [
    ["Zeit", formatRunTime(run.duration_ms), ""],
    ["Tempo", formatPace(averagePace(run)), "/km"],
    ["Energie", String(run.calories), "kcal"],
  ];
  return (
    <div className="alo-run-report">
      <p className="alo-run-report-distance">
        {formatDecimal(run.distance_m / 1000, 2)} <span>km</span>
      </p>
      <dl className="alo-run-stats" data-count="3">
        {facts.map(([label, value, unit]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {value} {unit && <small>{unit}</small>}
            </dd>
          </div>
        ))}
      </dl>
      <RunRoute points={path} />
      <RunSplits splits={kilometreSplits(path, run)} />
    </div>
  );
}
