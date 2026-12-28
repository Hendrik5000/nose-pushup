export const DARTS_THROWER_STANCE_STEP = 0.2;
const MIN_STANCE = -1;
const MAX_STANCE = 1;
const MAX_OFFSET_PX = 66;
const MAX_ARM_ROTATION_DEGREES = 27;

export function clampDartsThrowerStance(stance: number): number {
  if (!Number.isFinite(stance)) return 0;
  return Math.max(MIN_STANCE, Math.min(MAX_STANCE, stance));
}

export function shiftDartsThrowerStance(stance: number, direction: -1 | 1): number {
  const current = clampDartsThrowerStance(stance);
  return clampDartsThrowerStance(current + direction * DARTS_THROWER_STANCE_STEP);
}

export function getDartsThrowerOffsetPx(stance: number): number {
  return clampDartsThrowerStance(stance) * MAX_OFFSET_PX;
}

export function getDartsThrowerStanceLabel(stance: number): "links" | "Mitte" | "rechts" {
  const bounded = clampDartsThrowerStance(stance);
  if (bounded <= -0.08) return "links";
  if (bounded >= 0.08) return "rechts";
  return "Mitte";
}

export function getDartsThrowerArmRotation(angleDegrees: number): number {
  if (!Number.isFinite(angleDegrees)) return 0;
  const bounded = Math.max(-75, Math.min(75, angleDegrees));
  return Math.max(-MAX_ARM_ROTATION_DEGREES, Math.min(MAX_ARM_ROTATION_DEGREES, bounded * 0.38));
}
