import type { CSSProperties } from "react";
import { Check, Trophy } from "lucide-react";
import { CountUp } from "@/components/alo/CountUp";
import { ShareCard } from "@/components/ShareCard";
import { PetCheer } from "@/components/mira/PetCard";
import { getAloOwner } from "@/lib/alo-store";
import { formatPlain } from "@/lib/format-number";
import "./workout-result.css";

export type WorkoutResultValues = {
  count: number;
  durationMs: number;
  isBest: boolean;
  formScore?: number | null;
  cleanReps?: number | null;
  rpe?: number | null;
  plannedSets?: number;
  actualSets?: number;
  plannedReps?: number | null;
  actualReps?: number;
  partial?: boolean;
};

const clock = (ms: number) => {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/** The end of every training, in all designs. Sharing happens only on a click. */
export function WorkoutResult({
  result,
  exercise,
  seconds,
  onAgain,
}: {
  result: WorkoutResultValues;
  exercise: string;
  /** Counted in seconds instead of repetitions. */
  seconds: boolean;
  onAgain?: () => void;
}) {
  const { count, durationMs, isBest, partial, plannedSets, plannedReps, actualSets } = result;
  const unit = seconds ? "Sekunden" : "Wiederholungen";
  const title = isBest
    ? "Neuer Bestwert"
    : partial
      ? "Teiltraining gespeichert"
      : "Training abgeschlossen";
  const pace = !seconds && durationMs >= 5000 ? Math.round(count / (durationMs / 60_000)) : 0;
  const facts: [string, string][] = [];
  if (durationMs > 0) facts.push(["Dauer", clock(durationMs)]);
  if (plannedSets !== undefined) facts.push(["Sätze", `${actualSets ?? 0} von ${plannedSets}`]);
  if (plannedReps) facts.push(["Geplant", String(plannedReps)]);
  if (pace > 0) facts.push(["Pro Minute", String(pace)]);
  if (result.formScore != null)
    facts.push(["Technik", `${formatPlain(result.formScore, 1)} von 5`]);
  if (result.cleanReps != null && result.formScore != null)
    facts.push(["Sauber", String(result.cleanReps)]);
  if (result.rpe) facts.push(["Anstrengung", `${result.rpe} von 10`]);
  const share = plannedReps ? Math.min(1, (result.actualReps ?? count) / plannedReps) : 1;
  return (
    <section className="workout-result" data-best={isBest || undefined} aria-label="Ergebnis">
      {isBest && (
        <div className="workout-result-sparks" aria-hidden="true">
          {Array.from({ length: 14 }, (_, index) => (
            <i key={index} style={{ "--at": index } as CSSProperties} />
          ))}
        </div>
      )}
      <p>
        {isBest ? <Trophy aria-hidden="true" /> : <Check aria-hidden="true" />} {title}
      </p>
      <div className="workout-result-ring" style={{ "--share": share } as CSSProperties}>
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="54" />
          <circle cx="60" cy="60" r="54" pathLength={1} />
        </svg>
        <strong>
          <CountUp value={count} />
        </strong>
        <span>{unit}</span>
      </div>
      <h2>{exercise}</h2>
      {facts.length > 0 && (
        <dl>
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {!partial && <PetCheer userId={getAloOwner() ?? ""} />}
      <ShareCard
        stats={{
          title: exercise,
          headline: String(count),
          subline: `${unit}${isBest ? ", neuer Bestwert" : ""}`,
          rows: facts.slice(0, 4).map(([label, value]) => ({ label, value })),
        }}
      />
      {onAgain && (
        <button type="button" onClick={onAgain}>
          Neues Training
        </button>
      )}
    </section>
  );
}
