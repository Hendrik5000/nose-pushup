/**
 * Alo 1.237: Push-Up-Wochenplan - ehrlicher 3-Wochen-Fortschrittsplan,
 * abgeleitet aus dem echten Wiederholungs-Test (Alo 1.217, personal-tests.ts).
 * Kein medizinischer Rat; keine Sch\u00e4tzwerte - nur Skalierung des getesteten Maximums.
 */

import { MAX_REPS_LIMIT, clampMaxReps } from "./personal-tests";

export type PushupSet = { week: number; sets: number; repsPerSet: number; restSeconds: number };

export type PushupWeekPlan = {
  baseReps: number;
  weeks: PushupSet[];
  note: string;
  disclaimer: string;
};

export const PUSHUP_REST_SECONDS = 90;
const MIN_BASE_REPS = 5;

/**
 * Baut einen 3-Wochen-Plan aus dem letzten Test-Maximum.
 * Gibt einen ehrlichen Hinweis-String zur\u00fcck, wenn die Basis zu klein ist
 * (weniger als 5 Wiederholungen) - dann wird kein Plan versprochen.
 */
export function pushupWeekPlan(latestMaxReps: unknown): PushupWeekPlan | string {
  const base = clampMaxReps(latestMaxReps);
  if (base === null) return "Ung\u00fcltige Wiederholungszahl";
  if (base < MIN_BASE_REPS) {
    return `Noch nicht genug Basis: Mit ${base} Wiederholung${base === 1 ? "" : "en"} ist ein Progressionsplan verfr\u00fcht. Baue erst mit kurzen S\u00e4tzen eine Grundlage auf.`;
  }
  const round = (factor: number) => Math.max(1, Math.round(base * factor));
  return {
    baseReps: base,
    weeks: [
      { week: 1, sets: 3, repsPerSet: round(0.5), restSeconds: PUSHUP_REST_SECONDS },
      { week: 2, sets: 3, repsPerSet: round(0.65), restSeconds: PUSHUP_REST_SECONDS },
      { week: 3, sets: 3, repsPerSet: round(0.8), restSeconds: PUSHUP_REST_SECONDS },
    ],
    note: `Abgeleitet aus deinem letzten Test (${base} Wdh.). Pro Woche 3 Trainingstage, dazwischen je 1 Ruhetag.`,
    disclaimer: "Kein medizinischer Rat. Bei Schmerzen abbrechen.",
  };
}

/** Kompakte Anzeigezeile f\u00fcr eine Planwoche, z. B. "3 \u00d7 12 Wdh. \u00b7 90 s Pause". */
export function formatPushupWeekLine(week: PushupSet): string {
  return `${week.sets} \u00d7 ${week.repsPerSet} Wdh. \u00b7 ${week.restSeconds} s Pause`;
}

/** W\u00e4chst der Plan \u00fcber die Wochen? (Verankerung der Progression in Tests) */
export function pushupPlanIsProgressive(plan: PushupWeekPlan): boolean {
  return plan.weeks.every((w, i) => i === 0 || w.repsPerSet >= plan.weeks[i - 1].repsPerSet);
}
