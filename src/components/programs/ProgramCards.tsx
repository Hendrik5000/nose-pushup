import type { CSSProperties } from "react";
import { Play } from "lucide-react";
import { AloDisclosureSummary } from "@/components/alo/AloDisclosureSummary";
import { ContentActions } from "@/components/alo/ContentActions";
import {
  dayFocus,
  dayPlan,
  programLevel,
  programText,
  type Program,
  type ProgramDay,
} from "@/lib/programs";
import { wholeWords } from "@/lib/whole-words";
import { DayFigure } from "./ProgramRun";
import "./programs.css";

/** The programmes to choose from. Each one can be read day by day before it starts. */
export function ProgramCards({
  userId,
  programs,
  days,
  running,
  busy,
  onStart,
}: {
  userId: string;
  programs: Program[];
  days: ProgramDay[];
  running: boolean;
  busy: boolean;
  onStart: (programId: string) => void;
}) {
  return (
    <ul className="program-cards">
      {programs.map((program, index) => {
        const plan = days.filter((day) => day.program_id === program.id);
        return (
          <li key={program.id} data-figure-card style={{ "--i": index } as CSSProperties}>
            <div className="program-stage">
              <DayFigure day={plan.find((day) => day.exercise_id)} />
            </div>
            <div className="program-card-text">
              <div>
                <h3>{program.title}</h3>
                <ContentActions
                  userId={userId}
                  title={program.title}
                  text={programText(program, plan)}
                  source="Training"
                  triggerLabel="Programm speichern oder teilen"
                  iconOnly
                />
              </div>
              <p>{wholeWords(program.description)}</p>
              <ul aria-label="Umfang">
                <li>{program.weeks}&nbsp;Wochen</li>
                <li>{plan.length}&nbsp;Einheiten</li>
                <li>{programLevel(program)}</li>
              </ul>
            </div>
            {!running && (
              <div className="program-actions">
                <button
                  type="button"
                  data-primary
                  aria-label={`${program.title} starten`}
                  onClick={() => onStart(program.id)}
                  disabled={busy}
                >
                  <Play aria-hidden="true" /> Starten
                </button>
              </div>
            )}
            <details>
              <AloDisclosureSummary title="Plan ansehen" />
              <ol>
                {plan.map((day) => (
                  <li key={day.id}>
                    <span>{day.day_index}</span>
                    <strong>{dayFocus(day)}</strong>
                    <span>{dayPlan(day)}</span>
                  </li>
                ))}
              </ol>
              <p>
                Alle Einheiten der Reihe nach. Wie du sie auf die Wochen verteilst, entscheidest du.
              </p>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
