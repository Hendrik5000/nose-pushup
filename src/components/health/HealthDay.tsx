import { Plus, Watch } from "lucide-react";
import { HealthDayRings } from "./HealthDayRings";
import "./health-day.css";

/** Today in one card: each value once, with its ring where there is a goal, and how to add more. */
export function HealthDay({
  steps,
  sleepMinutes,
  kcal,
  missing,
  empty,
  onOpen,
}: {
  steps: number | null;
  sleepMinutes: number | null;
  kcal: number | null;
  /** What stands where a value is missing. */
  missing: string;
  /** What to say when none of them is there. */
  empty: string;
  onOpen: (sectionId: string) => void;
}) {
  const measured = steps !== null || sleepMinutes !== null || kcal !== null;
  return (
    <section
      id="health-today"
      tabIndex={-1}
      className="health-day"
      aria-labelledby="health-day-title"
    >
      <p>
        {new Date().toLocaleDateString("de-DE", {
          weekday: "long",
          day: "numeric",
          month: "long",
        })}
      </p>
      <h2 id="health-day-title">{measured ? "Dein Tag" : "Wie geht es dir heute?"}</h2>
      {measured ? (
        <HealthDayRings steps={steps} sleepMinutes={sleepMinutes} kcal={kcal} missing={missing} />
      ) : (
        <p className="health-day-empty">{empty}</p>
      )}
      <div className="health-day-actions">
        <button type="button" className="health-day-add" onClick={() => onOpen("health-entry")}>
          <Plus aria-hidden="true" /> Werte erfassen
        </button>
        <button type="button" onClick={() => onOpen("health-sources")}>
          <Watch aria-hidden="true" /> Uhr verbinden
        </button>
      </div>
    </section>
  );
}
