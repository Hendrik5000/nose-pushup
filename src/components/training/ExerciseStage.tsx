import type { CSSProperties } from "react";
import { Dumbbell } from "lucide-react";
import { exerciseFamily, exerciseTurn } from "@/lib/exercise-tone";
import { ExerciseFigure, hasFigure } from "./ExerciseFigure";
import "./exercise-tone.css";

/** Goes on the element that wears the colour of an exercise. */
export const exerciseTone = (id: string) => ({
  "data-exercise-tone": "",
  style: { "--exercise-turn": exerciseTurn(id) } as CSSProperties,
});

/** The small person who shows the movement, on the colour of the exercise around it. */
export function ExerciseStage({ id }: { id: string }) {
  const figure = exerciseFamily(id);
  return (
    <span className="alo-exercise-stage" aria-hidden="true">
      {hasFigure(figure) ? <ExerciseFigure id={figure} /> : <Dumbbell aria-hidden="true" />}
    </span>
  );
}
