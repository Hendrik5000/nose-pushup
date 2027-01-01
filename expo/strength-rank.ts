/** Where a lift stands, as a multiple of one's own body weight. Rough guide values that only
    compare with oneself: no ranking between people, nothing is saved or sent. */
export const LIFTS = [
  { id: "bench", label: "Bankdrücken", steps: [0.5, 0.75, 1, 1.5, 2] },
  { id: "squat", label: "Kniebeuge", steps: [0.75, 1, 1.5, 2, 2.5] },
  { id: "deadlift", label: "Kreuzheben", steps: [1, 1.25, 1.75, 2.5, 3] },
  { id: "press", label: "Schulterdrücken", steps: [0.35, 0.5, 0.7, 0.95, 1.25] },
  { id: "row", label: "Rudern", steps: [0.5, 0.7, 0.95, 1.3, 1.7] },
  { id: "pullup", label: "Klimmzug mit Zusatzgewicht", steps: [1, 1.15, 1.35, 1.65, 2] },
] as const;
export type LiftId = (typeof LIFTS)[number]["id"];

export const RANKS = ["Start", "Bronze", "Silber", "Gold", "Platin", "Diamant"] as const;

export type StrengthRank = {
  rank: (typeof RANKS)[number];
  level: number;
  /** The way from this rank to the next one, 0 to 1. */
  way: number;
  /** Kilograms the next rank needs, null at the top. */
  next: number | null;
};

/** `lifted` is the estimated best single, with the body itself for pull-ups. */
export function strengthRank(lift: LiftId, lifted: number, body: number): StrengthRank | null {
  if (!(lifted > 0) || !(body >= 25 && body <= 300) || lifted > 700) return null;
  const { steps } = LIFTS.find(({ id }) => id === lift)!;
  const times = lifted / body;
  const level = steps.filter((step) => times >= step).length;
  const from = level ? steps[level - 1] : 0;
  const to = steps[level];
  return {
    rank: RANKS[level],
    level,
    way: to === undefined ? 1 : (times - from) / (to - from),
    // Up to the next plate one can really load.
    next: to === undefined ? null : Math.ceil((to * body) / 2.5) * 2.5,
  };
}

/** The lift a written name means, or nothing for exercises without guide values. */
export const liftNamed = (name: string) => {
  const wanted = name.trim().toLocaleLowerCase("de");
  if (/^klimmz(u|ü)g/.test(wanted)) return LIFTS.find(({ id }) => id === "pullup");
  return LIFTS.find(({ label }) => label.toLocaleLowerCase("de") === wanted);
};
