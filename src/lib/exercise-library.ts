import { CALI_PATHS, getRecommendedSkill, getSkillStatus, type CaliSkill } from "./calisthenics";
import { searchExerciseCatalog } from "./exercise-catalog";

export type LoggedSet = { exercise_id: string; count: number; created_at: string };

/** The newest set of every exercise. The order in which the sets arrive does not matter. */
export function lastSets(sets: readonly LoggedSet[]): Record<string, LoggedSet> {
  const last: Record<string, LoggedSet> = {};
  for (const set of sets) {
    const known = last[set.exercise_id];
    if (!known || known.created_at < set.created_at) last[set.exercise_id] = set;
  }
  return last;
}

/** "heute", "gestern", "vor 5 Tagen": counted in calendar days, not in blocks of 24 hours. */
export function daysAgo(iso: string, now = new Date()): string {
  const then = new Date(iso);
  const day = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const days = Math.round((day(now) - day(then)) / 86_400_000);
  if (days <= 0) return "heute";
  if (days === 1) return "gestern";
  if (days < 14) return `vor ${days} Tagen`;
  if (days < 60) return `vor ${Math.floor(days / 7)} Wochen`;
  return `vor ${Math.floor(days / 30)} Monaten`;
}

/** A best or a set in words: seconds from one minute on read like a clock. */
export function amount(count: number, unit: "reps" | "seconds"): string {
  if (unit === "reps") return String(count);
  if (count < 60) return `${count} s`;
  return `${Math.floor(count / 60)}:${String(count % 60).padStart(2, "0")} min`;
}

/** How far each calisthenics path is, and what comes next. Without bests nothing is claimed. */
export function pathProgress(bests: Record<string, number> | null) {
  return CALI_PATHS.map((path) => ({
    id: path.id,
    name: path.name,
    steps: path.skills.map((skill) => ({
      id: skill.id,
      status: bests ? getSkillStatus(bests, skill) : null,
    })),
    mastered: bests
      ? path.skills.filter((skill) => getSkillStatus(bests, skill) === "mastered").length
      : null,
    next: bests ? getRecommendedSkill(bests, path).name : null,
  }));
}

export type FoundSkill = { skill: CaliSkill; pathId: string; pathName: string; step: number };

/** Skills that fit a search. An empty search finds none: they have their own section then. */
export function findSkills(query: string): FoundSkill[] {
  if (!query.trim()) return [];
  return CALI_PATHS.flatMap((path) =>
    searchExerciseCatalog(path.skills, query).map((skill) => ({
      skill,
      pathId: path.id,
      pathName: path.name,
      step: path.skills.indexOf(skill) + 1,
    })),
  );
}
