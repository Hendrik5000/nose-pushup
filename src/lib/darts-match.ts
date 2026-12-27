export const DARTS_START_SCORE = 301;
export const DARTS_DEFAULT_AI_SKILL = 38;
const MIN_AI_SKILL = 12;
const MAX_AI_SKILL = 78;

const legalDarts = Array.from(
  new Set([
    0,
    25,
    50,
    ...Array.from({ length: 20 }, (_, i) => i + 1).flatMap((n) => [n, n * 2, n * 3]),
  ]),
).sort((a, b) => a - b);
const legalDartSet = new Set(legalDarts);
const legalVisits = new Set<number>();
for (const a of legalDarts) {
  for (const b of legalDarts) {
    for (const c of legalDarts) legalVisits.add(a + b + c);
  }
}
const finishDarts = legalDarts.filter((n) => n > 0).sort((a, b) => b - a);

export function isValidDartsVisitScore(points: number): boolean {
  return Number.isInteger(points) && legalVisits.has(points);
}

/** Straight-out training variant: a legal one-, two- or three-dart finish, not double-out. */
export function possibleDartsFinish(score: number): number[] | null {
  if (!isValidDartsVisitScore(score) || score <= 0) return null;
  if (legalDartSet.has(score)) return [score];
  for (const a of finishDarts) {
    const b = score - a;
    if (b > 0 && legalDartSet.has(b)) return [a, b];
  }
  for (const a of finishDarts) {
    for (const b of finishDarts) {
      const c = score - a - b;
      if (c > 0 && legalDartSet.has(c)) return [a, b, c];
    }
  }
  return null;
}

function nearestLegalDart(value: number): number {
  let nearest = 0;
  for (const score of legalDarts) {
    if (Math.abs(score - value) < Math.abs(nearest - value)) nearest = score;
  }
  return nearest;
}

export type DartsSide = "player" | "ai";
export type DartsMatchStatus = "playing" | "finished";
export type DartsVisit = {
  side: DartsSide;
  points: number;
  before: number;
  after: number;
  bust: boolean;
  darts?: [number, number, number];
};
export type DartsMatch = {
  playerRemaining: number;
  aiRemaining: number;
  turn: DartsSide;
  status: DartsMatchStatus;
  winner: DartsSide | null;
  playerVisits: number[];
  aiVisits: number[];
  lastVisit: DartsVisit | null;
};
export type DartsProfile = {
  aiSkill: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
};

export function createDartsMatch(): DartsMatch {
  return {
    playerRemaining: DARTS_START_SCORE,
    aiRemaining: DARTS_START_SCORE,
    turn: "player",
    status: "playing",
    winner: null,
    playerVisits: [],
    aiVisits: [],
    lastVisit: null,
  };
}

/** Alo's optional darts profile stays local to this account on this device. */
export function dartsProfileStorageKey(userId: string): string {
  return `alo:darts-profile:v1:${userId}`;
}

export function defaultDartsProfile(): DartsProfile {
  return {
    aiSkill: DARTS_DEFAULT_AI_SKILL,
    matchesPlayed: 0,
    wins: 0,
    losses: 0,
  };
}

export function readDartsProfile(userId: string, storage?: Pick<Storage, "getItem">): DartsProfile {
  if (!userId) return defaultDartsProfile();
  try {
    const target = storage ?? (typeof window === "undefined" ? undefined : window.localStorage);
    if (!target) return defaultDartsProfile();
    const raw = target.getItem(dartsProfileStorageKey(userId));
    if (!raw) return defaultDartsProfile();
    const value: unknown = JSON.parse(raw);
    if (!isDartsProfile(value)) return defaultDartsProfile();
    return {
      aiSkill: value.aiSkill,
      matchesPlayed: value.matchesPlayed,
      wins: value.wins,
      losses: value.losses,
    };
  } catch {
    return defaultDartsProfile();
  }
}

export function saveDartsProfile(
  userId: string,
  profile: DartsProfile,
  storage?: Pick<Storage, "setItem">,
): boolean {
  if (!userId) return false;
  try {
    const target = storage ?? (typeof window === "undefined" ? undefined : window.localStorage);
    if (!target) return false;
    target.setItem(dartsProfileStorageKey(userId), JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}

export function finishDartsProfile(
  profile: DartsProfile,
  playerAverage: number,
  playerWon: boolean,
): DartsProfile {
  const observedAverage = clamp(Math.round(playerAverage), MIN_AI_SKILL, MAX_AI_SKILL);
  // The bot follows the player's recent scoring gradually, then nudges slightly
  // harder after a win and easier after a loss to keep matches close over time.
  const blendedSkill = profile.aiSkill * 0.8 + observedAverage * 0.2;
  return {
    aiSkill: clamp(Math.round(blendedSkill) + (playerWon ? 3 : -3), MIN_AI_SKILL, MAX_AI_SKILL),
    matchesPlayed: profile.matchesPlayed + 1,
    wins: profile.wins + (playerWon ? 1 : 0),
    losses: profile.losses + (playerWon ? 0 : 1),
  };
}

export function sampleAiDarts(
  skill: number,
  random: () => number = Math.random,
): [number, number, number] {
  const normalizedSkill = clamp(skill, MIN_AI_SKILL, MAX_AI_SKILL);
  const expectedDartPoints = normalizedSkill / 3;
  const spread = Math.max(7, expectedDartPoints * 1.65);
  const dart = () => {
    const randomValue = random();
    const safeRandom = Number.isFinite(randomValue) ? clamp(randomValue, 0, 1) : 0.5;
    return nearestLegalDart(
      clamp(Math.round(expectedDartPoints + (safeRandom - 0.5) * spread), 0, 60),
    );
  };
  return [dart(), dart(), dart()];
}

export function scoreDartsVisit(
  match: DartsMatch,
  side: DartsSide,
  points: number,
  darts?: [number, number, number],
): DartsMatch {
  if (match.status !== "playing" || match.turn !== side) {
    throw new Error("This side cannot throw right now.");
  }
  if (!isValidDartsVisitScore(points)) {
    throw new RangeError("A visit must be possible with three real darts.");
  }
  if (
    darts &&
    (darts.length !== 3 ||
      darts.some((value) => !legalDartSet.has(value)) ||
      darts.reduce((sum, value) => sum + value, 0) !== points)
  ) {
    throw new RangeError("Each dart and the visit total must agree.");
  }
  const before = side === "player" ? match.playerRemaining : match.aiRemaining;
  const bust = points > before;
  const after = bust ? before : before - points;
  const winner = after === 0 ? side : null;
  const visit: DartsVisit = { side, points, before, after, bust, ...(darts ? { darts } : {}) };
  const earnedPoints = bust ? 0 : points;
  return {
    ...match,
    playerRemaining: side === "player" ? after : match.playerRemaining,
    aiRemaining: side === "ai" ? after : match.aiRemaining,
    turn: side === "player" ? "ai" : "player",
    status: winner ? "finished" : "playing",
    winner,
    playerVisits: side === "player" ? [...match.playerVisits, earnedPoints] : match.playerVisits,
    aiVisits: side === "ai" ? [...match.aiVisits, earnedPoints] : match.aiVisits,
    lastVisit: visit,
  };
}

export function averageDartsVisit(visits: readonly number[]): number {
  if (!visits.length) return 0;
  return visits.reduce((sum, value) => sum + value, 0) / visits.length;
}

function isDartsProfile(value: unknown): value is DartsProfile {
  if (!value || typeof value !== "object") return false;
  const profile = value as Partial<DartsProfile>;
  return (
    typeof profile.aiSkill === "number" &&
    Number.isFinite(profile.aiSkill) &&
    profile.aiSkill >= MIN_AI_SKILL &&
    profile.aiSkill <= MAX_AI_SKILL &&
    Number.isInteger(profile.matchesPlayed) &&
    Number.isInteger(profile.wins) &&
    Number.isInteger(profile.losses) &&
    profile.matchesPlayed! >= 0 &&
    profile.wins! >= 0 &&
    profile.losses! >= 0 &&
    profile.wins! + profile.losses! === profile.matchesPlayed
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
