import { useCallback } from "react";
import { callSocial } from "@/lib/social";
import { useSocial } from "./parts";

type State = { unit: string; target: number; done: number; awarded: boolean };
const UNIT: Record<string, string> = { reps: "Push-Ups", seconds: "Sekunden Plank" };

/** The server checks the day's stored trainings and gives the bonus itself, once a day. */
export function MicroChallengeBonus({
  unit,
  target,
  todayReps,
  todayWorkouts,
}: {
  unit: string;
  target: number;
  todayReps: number;
  todayWorkouts: number;
}) {
  const load = useCallback(
    () => callSocial<State>("micro_challenge_sync", { p_unit: unit, p_target: target }),
    // New trainings are a reason to ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [unit, target, todayReps, todayWorkouts],
  );
  const { data } = useSocial<State>(load);
  if (!data) return null;
  const goal = data.unit === "workouts" ? "ein Training" : `${data.target} ${UNIT[data.unit]}`;
  return (
    <p role="status" className="mt-2 text-xs text-muted-foreground">
      {data.awarded ? "10 XP Bonus für heute gutgeschrieben." : `10 XP Bonus heute für ${goal}.`}
    </p>
  );
}
