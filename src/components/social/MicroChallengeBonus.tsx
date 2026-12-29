/** Self-reported training remains personal. No call to the old bonus endpoint before proof exists. */
export function MicroChallengeBonus(_props: {
  unit: string;
  target: number;
  todayReps: number;
  todayWorkouts: number;
}) {
  return (
    <p role="status" className="mt-2 text-xs text-muted-foreground">
      Persönlicher Fortschritt zählt. Ein zusätzlicher XP-Bonus benötigt einen unabhängigen
      Nachweis.
    </p>
  );
}
