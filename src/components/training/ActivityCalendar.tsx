import type { WorkoutActivityUnit } from "@/lib/workout-history";
import { localDateKey } from "@/lib/training-dates";
import { exerciseTone } from "./ExerciseStage";

const DAYS = 35;
const NAMES = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const UNITS: Record<WorkoutActivityUnit, [one: string, many: string]> = {
  seconds: ["Sekunde", "Sekunden"],
  reps: ["Wiederholung", "Wiederholungen"],
  sessions: ["Trainingseinheit", "Trainingseinheiten"],
};

/** Five weeks as a calendar: the more on a day, the stronger its colour. */
export function ActivityCalendar({
  activity,
  exercise,
  unit,
  today,
}: {
  activity: Map<string, number>;
  exercise: string;
  unit: WorkoutActivityUnit;
  today: string;
}) {
  const days = Array.from({ length: DAYS }, (_, index) => {
    const date = new Date(`${today}T12:00:00`);
    date.setDate(date.getDate() - (DAYS - 1 - index));
    const day = localDateKey(date);
    return { day, date, value: activity.get(day) ?? 0 };
  });
  const top = Math.max(1, ...days.map(({ value }) => value));
  const active = days.filter(({ value }) => value > 0).length;
  const before = (days[0].date.getDay() + 6) % 7;

  return (
    <div className="workout-calendar" {...(exercise === "all" ? {} : exerciseTone(exercise))}>
      <p>
        <strong>
          {active} {active === 1 ? "aktiver Tag" : "aktive Tage"}
        </strong>
        <span>in den letzten fünf Wochen</span>
      </p>
      <div className="workout-calendar-days" aria-hidden="true">
        {NAMES.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      <ol aria-label="Trainingsaktivität nach Tag der letzten fünf Wochen">
        {days.map(({ day, date, value }, index) => (
          <li
            key={day}
            data-level={value > 0 ? Math.max(1, Math.ceil((value / top) * 4)) : undefined}
            data-today={day === today || undefined}
            style={index === 0 ? { gridColumnStart: before + 1 } : undefined}
          >
            <span aria-hidden="true">{date.getDate()}</span>
            <span className="sr-only">
              {date.toLocaleDateString("de-DE", { day: "numeric", month: "long" })}:{" "}
              {value.toLocaleString("de-DE")} {UNITS[unit][value === 1 ? 0 : 1]}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
