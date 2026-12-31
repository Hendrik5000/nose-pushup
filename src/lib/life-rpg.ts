/** Six abilities that grow with what somebody really does in Alo. Nothing is bought or guessed. */
export const SKILLS = {
  strength: { name: "Stärke", from: "Training", turn: -160 },
  mind: { name: "Intelligenz", from: "Lernen und Quizze", turn: 60 },
  strategy: { name: "Strategie", from: "Schach und Denkspiele", turn: 110 },
  social: { name: "Sozial", from: "Gemeinsames mit Freunden", turn: -60 },
  creative: { name: "Kreativität", from: "Eigene Projekte", turn: 160 },
  discipline: { name: "Disziplin", from: "Ziele und Serien", turn: 10 },
} as const;
export type SkillId = keyof typeof SKILLS;
export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];

/** A null count means that the source could not be read, not that progress is zero. */
export type LifeFacts = {
  workouts: number | null;
  bosses: number | null;
  cardReviews: number | null;
  quizzes: number | null;
  grades: number | null;
  chessRounds: number | null;
  puzzleStars: number | null;
  gameRounds: number | null;
  arcadeGames: number | null;
  battles: number | null;
  friends: number | null;
  ownApps: number | null;
  diaryDays: number | null;
  capsules: number | null;
  longestStreak: number | null;
  tasksDone: number | null;
  habitDays: number | null;
};

const SOURCES: readonly (readonly [SkillId, keyof LifeFacts, points: number, label: string])[] = [
  ["strength", "workouts", 10, "Trainings"],
  ["strength", "bosses", 60, "besiegte Bosse"],
  ["mind", "cardReviews", 3, "gelernte Karten"],
  ["mind", "quizzes", 15, "gelöste Quizrunden"],
  ["mind", "grades", 5, "eingetragene Noten"],
  ["strategy", "chessRounds", 15, "Schachrunden"],
  ["strategy", "puzzleStars", 8, "Sterne in Kupferkern"],
  ["strategy", "gameRounds", 4, "weitere Spielrunden"],
  ["strategy", "arcadeGames", 10, "Spiele des Tages"],
  ["social", "battles", 15, "Battles"],
  ["social", "friends", 20, "Freunde"],
  ["creative", "ownApps", 40, "eigene Apps"],
  ["creative", "diaryDays", 10, "Tagebuchtage"],
  ["creative", "capsules", 20, "Zeitkapseln"],
  ["discipline", "longestStreak", 12, "Tage in der längsten Serie"],
  ["discipline", "tasksDone", 5, "erledigte Aufgaben"],
  ["discipline", "habitDays", 4, "Haken bei Gewohnheiten"],
];

export const LIFE_FACT_KEYS = [...new Set(SOURCES.map(([, fact]) => fact))];
export type LifeSourceStatus = "current" | "stale" | "missing";

/** Reject malformed counts before they can poison a progress bar or unlock a reward. */
export function validLifeCount(value: unknown): number | null {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= Math.floor(Number.MAX_SAFE_INTEGER / 1024)
    ? value
    : null;
}

/** Missing values retain only a previously confirmed value of the same account/epoch.
 * A successfully read zero or lower value still replaces the previous count. */
export function reconcileLifeFacts(next: Partial<LifeFacts> | null, previous?: LifeFacts | null) {
  const stale = new Set<keyof LifeFacts>();
  const entries = LIFE_FACT_KEYS.map((key) => {
    const current = validLifeCount(next?.[key]);
    if (current !== null) return [key, current] as const;
    const saved = validLifeCount(previous?.[key]);
    if (saved !== null) stale.add(key);
    return [key, saved] as const;
  });
  return { facts: Object.fromEntries(entries) as LifeFacts, stale };
}

export const MAX_SKILL = 20;
/** Points needed to stand on a level: 0, 40, 120, 240, 400 … */
export const skillNeeds = (level: number) => 20 * level * (level - 1);
export function skillLevel(points: number) {
  points = Number.isFinite(points) && points >= 0 ? points : 0;
  let level = 1;
  while (level < MAX_SKILL && points >= skillNeeds(level + 1)) level++;
  const from = skillNeeds(level);
  const to = skillNeeds(level + 1);
  return {
    level,
    share: level === MAX_SKILL ? 1 : (points - from) / (to - from),
    left: level === MAX_SKILL ? 0 : to - points,
  };
}

export type LifeSkill = ReturnType<typeof skillLevel> & {
  id: SkillId;
  points: number;
  sources: { label: string; count: number; points: number; status: LifeSourceStatus }[];
};

export function lifeSkills(
  facts: LifeFacts,
  stale: ReadonlySet<keyof LifeFacts> = new Set(),
): LifeSkill[] {
  return SKILL_IDS.map((id) => {
    const sources = SOURCES.filter(([skill]) => skill === id).map(([, fact, worth, label]) => {
      const valid = validLifeCount(facts[fact]);
      const count = valid ?? 0;
      const status: LifeSourceStatus =
        valid === null ? "missing" : stale.has(fact) ? "stale" : "current";
      return { label, count, points: count * worth, status };
    });
    const points = sources.reduce((sum, source) => sum + source.points, 0);
    return { id, points, sources, ...skillLevel(points) };
  });
}

export function lifeStatusText(skills: readonly LifeSkill[]): string | null {
  const all = skills.flatMap((skill) => skill.sources);
  const missing = all.some((source) => source.status === "missing");
  const stale = all.some((source) => source.status === "stale");
  if (missing && stale)
    return "Einige Werte fehlen, andere zeigen den letzten bestätigten Stand. Dein Fortschritt ist vorläufig.";
  if (missing)
    return "Einige Werte sind nicht verfügbar. Dein angezeigter Fortschritt ist ein Mindestwert.";
  if (stale)
    return "Einige Werte zeigen noch den letzten bestätigten Stand. Sie werden erneut abgeglichen.";
  return null;
}

export function lifeLevel(skills: readonly LifeSkill[]): { level: number; title: string } {
  const level = 1 + skills.reduce((sum, skill) => sum + skill.level - 1, 0);
  const best = skills.reduce((top, skill) => (skill.points > top.points ? skill : top));
  if (level === 1) return { level, title: "Am Anfang der Reise" };
  if (Math.min(...skills.map((skill) => skill.level)) >= 5) return { level, title: "Allrounder" };
  return { level, title: PATHS[best.id] };
}
const PATHS: Record<SkillId, string> = {
  strength: "Weg der Stärke",
  mind: "Weg des Wissens",
  strategy: "Weg der Strategie",
  social: "Weg der Freundschaft",
  creative: "Weg der Ideen",
  discipline: "Weg der Ausdauer",
};

/** What can be worn on one's own profile. */
export type LifeReward = {
  id: string;
  kind: "frame" | "badge";
  name: string;
  needs: string;
  open: boolean;
  skill: SkillId | null;
  tier: 1 | 2 | 3;
};
const FRAME_AT = 3;
const BADGES = [
  [1, 4, "Bronze"],
  [2, 8, "Silber"],
  [3, 14, "Gold"],
] as const;

export function lifeRewards(skills: readonly LifeSkill[]): LifeReward[] {
  const least = Math.min(...skills.map((skill) => skill.level));
  return [
    ...skills.map(
      (skill): LifeReward => ({
        id: `frame-${skill.id}`,
        kind: "frame",
        name: `Rahmen ${SKILLS[skill.id].name}`,
        needs: `${SKILLS[skill.id].name} Stufe\u00a0${FRAME_AT}`,
        open: skill.level >= FRAME_AT,
        skill: skill.id,
        tier: 1,
      }),
    ),
    {
      id: "frame-all",
      kind: "frame",
      name: "Rahmen Regenbogen",
      needs: "Alle Fähigkeiten Stufe\u00a03",
      open: least >= FRAME_AT,
      skill: null,
      tier: 3,
    },
    ...skills.flatMap((skill) =>
      BADGES.map(
        ([tier, at, metal]): LifeReward => ({
          id: `badge-${skill.id}-${tier}`,
          kind: "badge",
          name: `${SKILLS[skill.id].name} in ${metal}`,
          needs: `${SKILLS[skill.id].name} Stufe\u00a0${at}`,
          open: skill.level >= at,
          skill: skill.id,
          tier,
        }),
      ),
    ),
  ];
}
