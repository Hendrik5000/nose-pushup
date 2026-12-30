import { CALI_PATHS } from "./calisthenics";

/** How far the chosen colour is turned for an exercise, in degrees. */
const TURNS: Record<string, number> = {
  pushup: -160,
  situp: -20,
  squat: -85,
  plank: 70,
  burpee: 140,
  planche: 40,
  front_lever: -110,
  handstand: 110,
};

/** A calisthenics skill looks like the path it belongs to; everything else stands for itself. */
export function exerciseFamily(id: string): string {
  return CALI_PATHS.find((path) => path.skills.some((skill) => skill.id === id))?.id ?? id;
}

/** The same exercise has the same colour everywhere. */
export function exerciseTurn(id: string): number {
  const family = exerciseFamily(id);
  if (Object.hasOwn(TURNS, family)) return TURNS[family];
  let sum = 7;
  for (const letter of family) sum = (sum * 31 + letter.charCodeAt(0)) % 100_003;
  return (sum % 12) * 30;
}
