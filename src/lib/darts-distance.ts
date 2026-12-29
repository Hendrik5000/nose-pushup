import { scoreDartAt, type DartsPointerPoint } from "./darts-board";

// Coordinates use outer double-ring radii, positive y points down.
// The sight is zeroed for a horizontal velocity of 12 m/s at 3 metres.
export const rangeMetres = 3;
export const boardRadius = 0.17;
export const sightLimit = 1.65;
export function limitSight(value: number) {
  return Math.max(-sightLimit, Math.min(sightLimit, value));
}
export function distanceThrow(aim: DartsPointerPoint, speed: number) {
  const seconds = rangeMetres / speed;
  const drop = (4.905 * (seconds ** 2 - (rangeMetres / 12) ** 2)) / boardRadius;
  const x = aim.x,
    y = aim.y + drop;
  return { ...scoreDartAt(x, y), x, y, seconds };
}
