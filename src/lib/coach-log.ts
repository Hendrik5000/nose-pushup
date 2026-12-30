/** What the coach can enter for the user; the names are those of one and of several. */
const COACH_EXERCISES: Record<string, { one: string; many: string }> = {
  pushup: { one: "Liegestütz", many: "Liegestütze" },
  situp: { one: "Sit-up", many: "Sit-ups" },
  squat: { one: "Kniebeuge", many: "Kniebeugen" },
  plank: { one: "Sekunde Plank", many: "Sekunden Plank" },
  burpee: { one: "Burpee", many: "Burpees" },
};
export const COACH_EXERCISE_IDS = Object.keys(COACH_EXERCISES);

/** An exercise Alo does not know is never entered as another one. */
export function coachWorkout(args: Record<string, unknown>) {
  const exercise_id = String(args.exercise_id ?? "").toLowerCase();
  if (!Object.hasOwn(COACH_EXERCISES, exercise_id)) return null;
  const count = Math.max(1, Math.min(500, Number(args.count) | 0));
  const duration_ms = Math.max(0, Math.min(3600000, (Number(args.duration_s) | 0) * 1000));
  return { exercise_id, count, duration_ms };
}

/** Reads what was entered from the note of the server, also from older chats. */
export function readLogged(action: string) {
  const [, count, id] = /: (\d+) × (\w+)$/.exec(action) ?? [];
  if (!count || !Object.hasOwn(COACH_EXERCISES, id)) return null;
  const { one, many } = COACH_EXERCISES[id];
  return { id, text: `${count} ${Number(count) === 1 ? one : many} eingetragen` };
}

/** The sentence to report a workout with; the number is where the person starts typing. */
export function reportDraft(id: string) {
  const start = "Ich habe gerade ";
  const number = id === "plank" ? "60" : "10";
  return {
    text: `${start}${number} ${COACH_EXERCISES[id].many} gemacht`,
    from: start.length,
    to: start.length + number.length,
  };
}
export const coachExerciseName = (id: string) =>
  id === "plank" ? "Plank" : COACH_EXERCISES[id].many;
