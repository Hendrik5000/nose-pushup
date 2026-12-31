import type { RepQuality } from "@/hooks/useCameraDetection";

/** A point the camera found on the body, in shares of the picture. */
export type BodyPoint = { x: number; y: number; visibility?: number };

/** How a squat looks at one moment, in degrees. */
export type SquatPose = {
  /** Hip, knee, ankle: about 175 standing, 90 with level thighs. */
  knee: number;
  /** How far the upper body leans forward; 0 is upright. */
  lean: number;
};

const STANDING = 155;
/** From here on it is a repetition at all. */
const HALF = 125;
/** Thighs about level. */
const DEEP = 100;

const seen = (point: BodyPoint | undefined): point is BodyPoint =>
  !!point &&
  Number.isFinite(point.x) &&
  Number.isFinite(point.y) &&
  Number.isFinite(point.visibility) &&
  (point.visibility ?? 0) > 0.5;

/** Reads one picture; null when hip, knee and ankle of no side are to be seen. */
export function squatPose(
  points: readonly BodyPoint[],
  width: number,
  height: number,
): SquatPose | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  // Left, then right: shoulder, hip, knee, ankle.
  const sides = [
    [11, 23, 25, 27],
    [12, 24, 26, 28],
  ].flatMap((side) => {
    const [shoulder, hip, knee, ankle] = side.map((index) => points[index]);
    if (!seen(shoulder) || !seen(hip) || !seen(knee) || !seen(ankle)) return [];
    // A picture is wider than high, so shares of it alone would bend every angle.
    const ray = (to: BodyPoint, from: BodyPoint) => [
      (to.x - from.x) * width,
      (to.y - from.y) * height,
    ];
    const [up, down, back] = [ray(hip, knee), ray(ankle, knee), ray(shoulder, hip)];
    if (
      [up, down, back].some((ray) => !Number.isFinite(Math.hypot(...ray)) || Math.hypot(...ray) < 1)
    )
      return [];
    const kneeAngle = between(up, down),
      lean = between(back, [0, -1]);
    return Number.isFinite(kneeAngle) && Number.isFinite(lean) ? [{ knee: kneeAngle, lean }] : [];
  });
  if (!sides.length) return null;
  const mean = (key: keyof SquatPose) =>
    sides.reduce((sum, side) => sum + side[key], 0) / sides.length;
  return { knee: mean("knee"), lean: mean("lean") };
}

function between([ax, ay]: number[], [bx, by]: number[]): number {
  const size = Math.hypot(ax, ay) * Math.hypot(bx, by);
  if (!Number.isFinite(size) || size <= 0) return NaN;
  return (Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / size))) * 180) / Math.PI;
}

/** From 1 to 5 by depth, upper body and tempo. The most important hint comes first. */
export function gradeSquat(knee: number, lean: number, tempoMs: number): RepQuality {
  let grade = 5;
  const cues: string[] = [];
  const take = (points: number, cue?: string) => {
    grade -= points;
    if (cue) cues.push(cue);
  };
  if (knee > 115) take(2, "Tiefer");
  else if (knee > DEEP) take(1, "Etwas tiefer");
  if (lean > 60) take(1.5, "Brust hoch");
  else if (lean > 50) take(0.75, "Oberkörper aufrechter");
  if (tempoMs < 800) take(1, "Langsamer");
  else if (tempoMs > 6000) take(0.5);
  return {
    grade: Math.max(1, Math.round(grade * 2) / 2),
    full: knee <= DEEP + 10,
    depth: Math.round(knee),
    hipDeviation: Math.round(lean),
    tempoMs,
    cue: cues[0] ?? null,
  };
}

/** Follows the pictures one after another and reports each repetition once, back at the top. */
export function createSquatWatch(minIntervalMs = 600) {
  let down: { since: number; knee: number; lean: number } | null = null;
  let standing = false;
  let seenAt = -Infinity;
  let last = -Infinity;
  return (
    pose: SquatPose | null,
    now: number,
  ): { status: string; cue?: string; rep?: RepQuality } => {
    if (
      !pose ||
      !Number.isFinite(pose.knee) ||
      !Number.isFinite(pose.lean) ||
      !Number.isFinite(now) ||
      pose.knee < 0 ||
      pose.knee > 180 ||
      pose.lean < 0 ||
      pose.lean > 180
    ) {
      down = null;
      standing = false;
      seenAt = -Infinity;
      return { status: "Körper nicht zuverlässig erkannt" };
    }
    if (now < seenAt || now - seenAt > 1500) {
      down = null;
      standing = false;
    }
    seenAt = now;
    const degrees = `${Math.round(pose.knee)}°`;
    if (!down) {
      if (pose.knee >= STANDING) standing = true;
      if (!standing) return { status: "Zuerst aufrecht stehen" };
      if (pose.knee > HALF) return { status: `Oben · ${degrees}` };
      down = { since: now, ...pose };
      return { status: `Runter · ${degrees}` };
    }
    if (pose.knee < STANDING) {
      // Judged is the lowest moment and the furthest lean on the way.
      down.knee = Math.min(down.knee, pose.knee);
      down.lean = Math.max(down.lean, pose.lean);
      return {
        status: `Unten · ${degrees}`,
        ...(pose.lean > 60 ? { cue: "Brust hoch" } : {}),
      };
    }
    const { since, knee, lean } = down;
    down = null;
    if (now - last < minIntervalMs) return { status: `Oben · ${degrees}` };
    last = now;
    const rep = gradeSquat(knee, lean, now - since);
    return { status: `Oben · ${degrees}`, rep };
  };
}
