export function secondsLeft(deadline: number, now: number) {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}
export function milestone(previous: string | null, level: number) {
  const seen = Number(previous);
  const valid = Number.isInteger(seen) && seen >= 1 && seen <= 50;
  return { celebrate: valid && level > seen, highest: valid ? Math.max(seen, level) : level };
}
/** Once a day, and only when the goal was seen open before: opening Alo late is no new success. */
export function goalMoment(stored: string | null, today: string, reached: boolean) {
  const open = `${today}:open`;
  if (!reached) return { celebrate: false, store: stored === `${today}:done` ? null : open };
  if (stored === `${today}:done`) return { celebrate: false, store: null };
  return { celebrate: stored === open, store: `${today}:done` };
}
export function reorder<T>(items: readonly T[], index: number, direction: 1 | -1) {
  const copy = [...items];
  const target = index + direction;
  if (
    Number.isInteger(index) &&
    target >= 0 &&
    target < copy.length &&
    index >= 0 &&
    index < copy.length
  )
    [copy[index], copy[target]] = [copy[target], copy[index]];
  return copy;
}
export const drills = {
  pushup: "Liegestütze",
  squat: "Kniebeugen",
  situp: "Sit-ups",
  plank: "Plank",
  burpee: "Burpees",
};
export type PlanStep = { id: string; drill: keyof typeof drills; sets: number; target: number };
export function validStep(value: unknown): value is PlanStep {
  const step = value as PlanStep;
  return (
    !!step &&
    typeof step.id === "string" &&
    typeof step.drill === "string" &&
    Object.hasOwn(drills, step.drill) &&
    Number.isInteger(step.sets) &&
    step.sets >= 1 &&
    step.sets <= 20 &&
    Number.isInteger(step.target) &&
    step.target >= 1 &&
    step.target <= 999
  );
}
export function nextStep(plan: readonly PlanStep[], index: number, set: number) {
  if (!plan[index]) return null;
  if (set < plan[index].sets) return { index, set: set + 1 };
  return plan[index + 1] ? { index: index + 1, set: 1 } : null;
}
