import type { MuscleId } from "./muscles";

/** A body made of round parts: x to the side, y down, z towards the one who looks at it. */
type Part = {
  muscle?: MuscleId;
  at: readonly [x: number, y: number, z: number];
  size: readonly [x: number, y: number, z: number];
  /** On both sides of the body. */
  twin?: true;
};
const PARTS: readonly Part[] = [
  { at: [0, 14, 0], size: [9, 12, 10] },
  { at: [0, 29, -1], size: [4.5, 6, 5] },
  { at: [0, 52, 0], size: [17, 20, 10] },
  { at: [0, 76, 0], size: [13.5, 15, 8.5] },
  { at: [0, 93, 0], size: [15, 10, 9.5] },
  { muscle: "chest", at: [7.6, 47, 7.4], size: [8, 7, 4.6], twin: true },
  { muscle: "core", at: [3.9, 62, 8.4], size: [3.7, 3.4, 2.6], twin: true },
  { muscle: "core", at: [3.9, 69.5, 8], size: [3.7, 3.4, 2.6], twin: true },
  { muscle: "core", at: [3.7, 77, 7.6], size: [3.6, 3.6, 2.6], twin: true },
  { muscle: "core", at: [0, 86, 7.4], size: [5.4, 5, 2.8] },
  { muscle: "core", at: [10.8, 74, 2.6], size: [3.6, 9, 5], twin: true },
  { muscle: "back", at: [0, 41, -6], size: [10, 8, 4.8] },
  { muscle: "back", at: [8.8, 57, -6], size: [8, 14, 5], twin: true },
  { muscle: "back", at: [3.9, 77, -6], size: [3.6, 9, 3.4], twin: true },
  { muscle: "shoulders", at: [20, 42.5, 0], size: [7, 7.6, 7], twin: true },
  { muscle: "arms", at: [24, 58, 0], size: [5, 12, 5.4], twin: true },
  { at: [27.4, 79, 1], size: [4, 12, 4.2], twin: true },
  { at: [29.4, 95, 2], size: [3.2, 6, 3.4], twin: true },
  { muscle: "glutes", at: [7, 97, -6.6], size: [8, 8.2, 6.6], twin: true },
  { muscle: "thighs", at: [8.6, 117, 0], size: [8, 20, 8.6], twin: true },
  { at: [8.6, 139, 1], size: [5, 5.4, 5.2], twin: true },
  { at: [8.6, 157, 1], size: [4.3, 16, 4.6], twin: true },
  { muscle: "calves", at: [8.6, 152, -3.4], size: [5, 10.5, 4.4], twin: true },
  { at: [9, 177, 4.6], size: [4.2, 3.4, 8.4], twin: true },
];
const ALL = PARTS.flatMap((part) =>
  part.twin ? [part, { ...part, at: [-part.at[0], part.at[1], part.at[2]] as Part["at"] }] : [part],
);

export type Shape = {
  key: number;
  muscle?: MuscleId;
  x: number;
  y: number;
  rx: number;
  ry: number;
  z: number;
};

/** The body seen from an angle in degrees; what stands in front comes last. */
export function bodyFrom(angle: number): Shape[] {
  const turn = (angle * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return ALL.map(({ muscle, at: [x, y, z], size: [a, b, c] }, key) => ({
    key,
    muscle,
    x: x * cos + z * sin,
    y,
    rx: Math.hypot(a * cos, c * sin),
    ry: b,
    z: z * cos - x * sin,
  })).sort((a, b) => a.z - b.z);
}

/** From where a muscle is seen best. */
export const BEST_VIEW: Record<MuscleId, number> = {
  chest: 0,
  shoulders: 20,
  arms: 40,
  core: 0,
  back: 180,
  glutes: 180,
  thighs: 0,
  calves: 180,
};
