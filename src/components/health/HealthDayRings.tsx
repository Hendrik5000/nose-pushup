import type { CSSProperties } from "react";
import { Flame, Footprints, Moon } from "lucide-react";
import { CountUp } from "@/components/alo/CountUp";
import { getStepsGoal } from "@/lib/extra-features";
import { formatDecimal } from "@/lib/format-number";
import { SLEEP_GOAL_HOURS } from "@/lib/sleep-log";

const hours = (value: number) => `${formatDecimal(value)} h`;
const energy = (value: number) => `${Math.round(value).toLocaleString("de-DE")} kcal`;

/**
 * Today's steps and sleep as two rings that draw themselves when the page opens, and the active
 * energy beside them, which has no goal and so no ring. Only recorded values get one; the words
 * say the same without colour.
 */
export function HealthDayRings({
  steps,
  sleepMinutes,
  kcal,
  missing = "Nicht erfasst",
}: {
  steps: number | null;
  sleepMinutes: number | null;
  kcal: number | null;
  missing?: string;
}) {
  const goal = getStepsGoal();
  const values = [
    {
      name: "steps",
      label: "Schritte",
      Icon: Footprints,
      value: steps,
      share: steps === null ? null : steps / goal,
      target: goal.toLocaleString("de-DE"),
      radius: 42,
    },
    {
      name: "sleep",
      label: "Schlaf",
      Icon: Moon,
      value: sleepMinutes === null ? null : sleepMinutes / 60,
      text: hours,
      share: sleepMinutes === null ? null : sleepMinutes / 60 / SLEEP_GOAL_HOURS,
      target: `${SLEEP_GOAL_HOURS} h`,
      radius: 29,
    },
    { name: "energy", label: "Aktive Energie", Icon: Flame, value: kcal, text: energy },
  ];
  if (values.every(({ value }) => value === null)) return null;

  return (
    <div className="health-rings">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {values.map(
          ({ name, share, radius }) =>
            radius && (
              <g key={name} data-ring={name}>
                <circle className="health-ring-track" cx="50" cy="50" r={radius} />
                {typeof share === "number" && (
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
            ),
        )}
      </svg>
      <ul aria-label="Erfasste Tageswerte">
        {values.map(({ name, label, Icon, value, text, share, target }) => (
          <li key={name} data-ring={name}>
            <Icon aria-hidden="true" />
            <span>{label}</span>
            <strong>{value === null ? "—" : <CountUp value={value} text={text} />}</strong>
            {(value === null || target) && (
              <small>
                {value === null ? missing : `${Math.round((share ?? 0) * 100)} % von ${target}`}
              </small>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
