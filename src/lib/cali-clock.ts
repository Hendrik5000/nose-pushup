import { allSkills, type CaliSkill } from "./calisthenics";

/** Seconds to get into position before a hold is counted. */
export const READY_SECONDS = 5;
export const REST_STEP = 15;
export const REST_MIN = 30;
export const REST_MAX = 300;

/** Time is always read from the clock: counted ticks stand still while the phone is locked. */
export const secondsSince = (start: number, now = Date.now()) =>
  Math.max(0, Math.floor((now - start) / 1000));
export const secondsUntil = (end: number, now = Date.now()) =>
  Math.max(0, Math.ceil((end - now) / 1000));

/** A longer or shorter pause, for this one and for the next ones. */
export function changeRest(rest: { length: number; end: number }, by: number, now = Date.now()) {
  const length = Math.min(REST_MAX, Math.max(REST_MIN, rest.length + by));
  return { length, end: Math.max(now, rest.end + (length - rest.length) * 1000) };
}

export type CaliGoal = { count: number; opens: CaliSkill | null };

/**
 * What the next set is for: the value that opens the following skill, else the one that masters
 * this skill. Null once both are reached, or while the best value is unknown.
 */
export function caliGoal(skill: CaliSkill, best: number | null): CaliGoal | null {
  if (best === null) return null;
  const next = allSkills().find((other) => other.prerequisite === skill.id) ?? null;
  if (next && best < next.unlock_threshold) return { count: next.unlock_threshold, opens: next };
  return best < skill.mastery_threshold ? { count: skill.mastery_threshold, opens: null } : null;
}

/** The skill that this set has just opened; it was still closed with the best value before. */
export function openedSkill(skill: CaliSkill, before: number | null, count: number) {
  const goal = caliGoal(skill, before);
  return goal?.opens && count >= goal.count ? goal.opens : null;
}
