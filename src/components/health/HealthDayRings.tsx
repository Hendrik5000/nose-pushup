import type { CSSProperties } from "react";
import { CountUp } from "@/components/alo/CountUp";
import { getStepsGoal } from "@/lib/extra-features";
import { SLEEP_GOAL_HOURS } from "@/lib/sleep-log";

const percent = (value: number) => `${Math.round(value)} %`;

/**
 * Today's steps and sleep as two rings that draw themselves when the page opens.
 * Only recorded values get a ring; the numbers beside it say the same without colour.
 */
export function HealthDayRings({
  steps,
  sleepMinutes,
}: {
  steps: number | null;
  sleepMinutes: number | null;
}) {
  const goal = getStepsGoal();
  const rings = [
    {
      name: "steps",
      label: "Schritte",
      share: steps === null ? null : steps / goal,
      target: `von ${goal.toLocaleString("de-DE")}`,
      radius: 42,
    },
    {
      name: "sleep",
      label: "Schlaf",
      share: sleepMinutes === null ? null : sleepMinutes / 60 / SLEEP_GOAL_HOURS,
      target: `von ${SLEEP_GOAL_HOURS} h`,
      radius: 29,
    },
  ];
  if (rings.every(({ share }) => share === null)) return null;

  return (
    <div className="health-rings">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {rings.map(({ name, share, radius }) => (
          <g key={name} data-ring={name}>
            <circle className="health-ring-track" cx="50" cy="50" r={radius} />
            {share !== null && (
              <circle
                className="health-ring-value"
                cx="50"
                cy="50"
                r={radius}
                pathLength={100}
                style={{ "--share": Math.min(100, share * 100) } as CSSProperties}
              />
            )}
          </g>
        ))}
      </svg>
      <ul aria-label="Heute im Vergleich zum Tagesziel">
        {rings.map(({ name, label, share, target }) => (
          <li key={name} data-ring={name}>
            <span>{label}</span>
            <strong>{share === null ? "—" : <CountUp value={share * 100} text={percent} />}</strong>
            <small>{share === null ? "Nicht erfasst" : target}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}
