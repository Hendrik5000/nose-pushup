export const DARTS_SECTOR_ORDER = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
] as const;

const INNER_BULL_RADIUS = 6.35 / 170;
const OUTER_BULL_RADIUS = 15.9 / 170;
const TRIPLE_INNER_RADIUS = 99 / 170;
const TRIPLE_OUTER_RADIUS = 107 / 170;
const DOUBLE_INNER_RADIUS = 162 / 170;

export type DartsBoardArea = "miss" | "single" | "double" | "triple" | "outer-bull" | "bull";
export type DartsMultiplier = 0 | 1 | 2 | 3;

export type DartsBoardHit = {
  score: number;
  segment: number | null;
  multiplier: DartsMultiplier;
  area: DartsBoardArea;
  label: string;
};

const miss: DartsBoardHit = {
  score: 0,
  segment: null,
  multiplier: 0,
  area: "miss",
  label: "Fehlwurf · 0",
};

/** Coordinates are measured from the board centre in outer-double-ring radii. */
export function scoreDartAt(x: number, y: number): DartsBoardHit {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return miss;
  const radius = Math.hypot(x, y);
  if (radius > 1) return miss;
  if (radius <= INNER_BULL_RADIUS) {
    return { score: 50, segment: null, multiplier: 2, area: "bull", label: "Bullseye · 50" };
  }
  if (radius <= OUTER_BULL_RADIUS) {
    return {
      score: 25,
      segment: null,
      multiplier: 1,
      area: "outer-bull",
      label: "Outer Bull · 25",
    };
  }

  const angle = (Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI);
  const sectorIndex =
    Math.floor((angle + Math.PI / 20) / (Math.PI / 10)) % DARTS_SECTOR_ORDER.length;
  const segment = DARTS_SECTOR_ORDER[sectorIndex]!;
  const multiplier: DartsMultiplier =
    radius >= DOUBLE_INNER_RADIUS
      ? 2
      : radius >= TRIPLE_INNER_RADIUS && radius <= TRIPLE_OUTER_RADIUS
        ? 3
        : 1;
  const area: DartsBoardArea = multiplier === 3 ? "triple" : multiplier === 2 ? "double" : "single";
  const score = segment * multiplier;
  const prefix = multiplier === 3 ? "T" : multiplier === 2 ? "D" : "";
  return {
    score,
    segment,
    multiplier,
    area,
    label: `${prefix}${segment} · ${score}`,
  };
}

/** Scores accepted by the keyboard alternative for a single real dart. */
export function isValidDartScore(score: number): boolean {
  return (
    Number.isInteger(score) &&
    (score === 0 ||
      score === 25 ||
      score === 50 ||
      DARTS_SECTOR_ORDER.some(
        (segment) => score === segment || score === 2 * segment || score === 3 * segment,
      ))
  );
}
