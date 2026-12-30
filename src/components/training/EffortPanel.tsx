import type { CSSProperties } from "react";
import { Minus, Plus } from "lucide-react";
import "./training-session.css";

const EFFORT = [
  "Sehr leicht",
  "Leicht",
  "Locker",
  "Etwas schwer",
  "Mittel",
  "Ziemlich schwer",
  "Schwer",
  "Sehr schwer",
  "Fast alles gegeben",
  "Nichts ging mehr",
];

/** After a set: put the number right if it is wrong, then one tap on how hard it was. */
export function EffortPanel({
  title,
  count,
  seconds,
  hint,
  onCount,
  onEffort,
  onSkip,
  back,
  busy,
}: {
  title: string;
  count: number;
  seconds: boolean;
  /** What the tap does. */
  hint: string;
  /** Without it the number stands as it is. */
  onCount?: (count: number) => void;
  onEffort: (effort: number) => void;
  onSkip?: () => void;
  back: { label: string; onClick: () => void };
  busy?: boolean;
}) {
  return (
    <section
      className="training-session-stage"
      data-effort=""
      aria-label="Anstrengung"
      aria-busy={busy}
    >
      <p>{title}</p>
      <div className="training-session-count" role="group" aria-label="Zahl anpassen">
        {onCount && (
          <button
            type="button"
            aria-label="Eins weniger"
            disabled={busy || count <= 1}
            onClick={() => onCount(count - 1)}
          >
            <Minus aria-hidden="true" />
          </button>
        )}
        <output aria-live="polite">
          <strong>{count}</strong> <span>{seconds ? "Sekunden" : "Wiederholungen"}</span>
        </output>
        {onCount && (
          <button
            type="button"
            aria-label="Eins mehr"
            disabled={busy || count >= 1000}
            onClick={() => onCount(count + 1)}
          >
            <Plus aria-hidden="true" />
          </button>
        )}
      </div>
      <h2>Wie schwer war das?</h2>
      <p>1 ist sehr leicht, 10 alles gegeben. {hint}</p>
      <div className="training-session-effort">
        {EFFORT.map((label, index) => (
          <button
            key={label}
            type="button"
            className="alo-effort"
            aria-label={`${index + 1} von 10 · ${label}`}
            style={{ "--effort": index + 1 } as CSSProperties}
            disabled={busy}
            onClick={() => onEffort(index + 1)}
          >
            {index + 1}
          </button>
        ))}
      </div>
      <div className="training-session-links">
        {onSkip && (
          <button type="button" disabled={busy} onClick={onSkip}>
            Ohne Angabe speichern
          </button>
        )}
        <button type="button" disabled={busy} onClick={back.onClick}>
          {back.label}
        </button>
      </div>
    </section>
  );
}
