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
  if (typeof args?.exercise_id !== "string") return null;
  const exercise_id = args.exercise_id.toLowerCase();
  if (!Object.hasOwn(COACH_EXERCISES, exercise_id)) return null;
  const count = args.count;
  const duration = args.duration_s === undefined ? 0 : args.duration_s;
  if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > 500)
    return null;
  if (
    typeof duration !== "number" ||
    !Number.isInteger(duration) ||
    duration < 0 ||
    duration > 3600
  )
    return null;
  return { exercise_id, count, duration_ms: duration * 1000 };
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
