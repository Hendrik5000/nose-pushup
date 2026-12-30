/** Everything a run is measured with. No browser in here, so that every rule can be tested. */

export type RunPoint = {
  lat: number;
  lon: number;
  /** When the point was reached (epoch milliseconds). */
  t: number;
  /** Metres run up to here. Missing in runs saved before Alo wrote it down. */
  d?: number;
  /** Milliseconds run up to here, breaks left out. */
  e?: number;
  /** The way to this point was not recorded: first point after a break or a wrong position. */
  s?: 1;
};
export type RunFix = { lat: number; lon: number; accuracy: number; t: number };
export type RunSummary = {
  id: string;
  distance_m: number;
  duration_ms: number;
  calories: number;
  created_at: string;
};

/** Less accurate positions say too little about where someone is. */
export const MAX_ACCURACY_M = 25;
/** Below this a run is not worth keeping. */
export const MIN_RUN_M = 10;
/** Faster than any runner: the position jumped. */
const MAX_SPEED = 10;
const PATH_LIMIT = 500;
const RADIUS = 6_371_000;
const RAD = Math.PI / 180;

/** Metres east and north from `a` to `b`. */
function offset(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  return {
    x: (b.lon - a.lon) * RAD * RADIUS * Math.cos(((a.lat + b.lat) / 2) * RAD),
    y: (b.lat - a.lat) * RAD * RADIUS,
  };
}
export function metresBetween(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
): number {
  const { x, y } = offset(a, b);
  return Math.hypot(x, y);
}

/**
 * Where the runner most likely is: position and speed (a constant-velocity Kalman filter). It
 * follows bends, while plain averaging cuts every corner and so measures a run too short.
 */
type Estimate = {
  lat: number;
  lon: number;
  vx: number;
  vy: number;
  /** Uncertainty of position and speed, the same in both directions. */
  a: number;
  b: number;
  c: number;
  t: number;
};
const ACCELERATION = 0.5;

function noise(accuracy: number) {
  return Math.max(1.5, accuracy * 0.5) ** 2;
}
function firstEstimate(fix: RunFix): Estimate {
  const { lat, lon, t, accuracy } = fix;
  return { lat, lon, vx: 0, vy: 0, a: noise(accuracy), b: 0, c: 9, t };
}
function nextEstimate(last: Estimate, fix: RunFix): Estimate {
  const dt = (fix.t - last.t) / 1000;
  const cos = Math.cos(last.lat * RAD);
  const lat = last.lat + (last.vy * dt) / (RAD * RADIUS);
  const lon = last.lon + (last.vx * dt) / (RAD * RADIUS * cos);
  const a = last.a + 2 * dt * last.b + dt * dt * last.c + (ACCELERATION * dt ** 3) / 3;
  const b = last.b + dt * last.c + (ACCELERATION * dt * dt) / 2;
  const c = last.c + ACCELERATION * dt;
  const g = a / (a + noise(fix.accuracy));
  const h = b / (a + noise(fix.accuracy));
  const error = offset({ lat, lon }, fix);
  return {
    lat: lat + (g * error.y) / (RAD * RADIUS),
    lon: lon + (g * error.x) / (RAD * RADIUS * cos),
    vx: last.vx + h * error.x,
    vy: last.vy + h * error.y,
    a: (1 - g) * a,
    b: (1 - g) * b,
    c: c - h * b,
    t: fix.t,
  };
}

export type RunTrack = {
  points: RunPoint[];
  distance: number;
  estimate: Estimate | null;
  /** Positions in a row that did not fit. Several of them mean that the old one was wrong. */
  rejected: number;
  /** The next point starts a new piece of the route. */
  broken: boolean;
};
export const emptyTrack = (): RunTrack => ({
  points: [],
  distance: 0,
  estimate: null,
  rejected: 0,
  broken: false,
});

/** After a break the way in between was not run, wherever it goes on. */
export function breakTrack(track: RunTrack): RunTrack {
  return { ...track, estimate: null, rejected: 0, broken: track.points.length > 0 };
}

/** Without a position for this long, speed and direction from before are worth nothing. */
const GAP_MS = 15_000;

/** Takes a position in. Returns the same track if there was nothing to learn from it. */
export function addFix(track: RunTrack, fix: RunFix, elapsed: number): RunTrack {
  if (!(fix.accuracy <= MAX_ACCURACY_M)) return track;
  const { estimate } = track;
  if (estimate && fix.t <= estimate.t) return track;
  if (estimate) {
    const seconds = (fix.t - estimate.t) / 1000;
    if (metresBetween(estimate, fix) > MAX_SPEED * seconds + 2 * fix.accuracy + 10) {
      const rejected = track.rejected + 1;
      return rejected < 4 ? { ...track, rejected } : addFix(breakTrack(track), fix, elapsed);
    }
  }
  const next =
    estimate && fix.t - estimate.t < GAP_MS ? nextEstimate(estimate, fix) : firstEstimate(fix);
  const point = { lat: round(next.lat), lon: round(next.lon), t: fix.t, e: Math.round(elapsed) };
  const last = track.points.at(-1);
  if (!last || track.broken)
    return {
      points: [
        ...track.points,
        { ...point, d: Math.round(track.distance), ...(last ? { s: 1 as const } : {}) },
      ],
      distance: track.distance,
      estimate: next,
      rejected: 0,
      broken: false,
    };
  // Counted in steps that are longer than the error, or standing still would add up to a run.
  const step = metresBetween(last, point);
  if (step < Math.max(8, fix.accuracy * 1.5)) return { ...track, estimate: next, rejected: 0 };
  const distance = track.distance + step;
  return {
    points: [...track.points, { ...point, d: Math.round(distance) }],
    distance,
    estimate: next,
    rejected: 0,
    broken: false,
  };
}
/** About ten centimetres. */
const round = (degrees: number) => Math.round(degrees * 1e6) / 1e6;

/** The whole route with at most `limit` points; both ends of every piece stay. */
export function thinPath(points: RunPoint[], limit = PATH_LIMIT): RunPoint[] {
  if (points.length <= limit) return points;
  const kept = new Set<number>([0, points.length - 1]);
  points.forEach((point, index) => {
    if (point.s && kept.size < limit - 2) kept.add(index - 1).add(index);
  });
  const room = limit - kept.size;
  for (let step = 1; step <= room; step++)
    kept.add(Math.round((step * (points.length - 1)) / (room + 1)));
  return points.filter((_, index) => kept.has(index));
}

/** What a saved run knows about its route. Anything else in the column is left out. */
export function readPath(value: unknown): RunPoint[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: Partial<RunPoint> | null) => {
    const { lat, lon, t, d, e, s } = entry ?? {};
    const known = [lat, lon, t].every((part) => typeof part === "number" && Number.isFinite(part));
    if (!known || Math.abs(lat!) > 90 || Math.abs(lon!) > 180) return [];
    return [
      {
        lat: lat!,
        lon: lon!,
        t: t!,
        ...(Number.isFinite(d) && Number.isFinite(e) ? { d, e } : {}),
        ...(s ? { s: 1 as const } : {}),
      },
    ];
  });
}

/** The connected pieces of a route. */
export function pathPieces(points: RunPoint[]): RunPoint[][] {
  const pieces: RunPoint[][] = [];
  for (const point of points) {
    if (point.s || !pieces.length) pieces.push([]);
    pieces.at(-1)!.push(point);
  }
  return pieces;
}

export type RunSplit = {
  /** 1 for the first kilometre. */
  km: number;
  metres: number;
  ms: number;
  /** Milliseconds per kilometre. */
  pace: number;
};

/** When `metres` had been run, between two points in proportion. */
function elapsedAt(points: RunPoint[], metres: number): number | null {
  for (let index = 1; index < points.length; index++) {
    const from = points[index - 1];
    const to = points[index];
    if (to.d! < metres || to.d! === from.d!) continue;
    return from.e! + ((metres - from.d!) / (to.d! - from.d!)) * (to.e! - from.e!);
  }
  return null;
}

/** Time for each kilometre, and for the rest after the last whole one if that is long enough. */
export function kilometreSplits(
  points: RunPoint[],
  run: { distance_m: number; duration_ms: number },
): RunSplit[] {
  if (points.length < 2 || points.some((point) => point.d === undefined || point.e === undefined))
    return [];
  const splits: RunSplit[] = [];
  let before = 0;
  for (let km = 1; km * 1000 <= run.distance_m; km++) {
    const at = elapsedAt(points, km * 1000);
    if (at === null) break;
    splits.push({ km, metres: 1000, ms: at - before, pace: at - before });
    before = at;
  }
  const rest = run.distance_m - splits.length * 1000;
  // A few metres more say nothing about the pace.
  if (splits.length && rest >= 100 && rest < 1000 && run.duration_ms > before) {
    const ms = run.duration_ms - before;
    splits.push({ km: splits.length + 1, metres: rest, ms, pace: (ms / rest) * 1000 });
  }
  return splits;
}

/** Pace over about the last 200 metres in milliseconds per kilometre, or null. */
export function currentPace(points: RunPoint[], elapsed: number): number | null {
  const last = points.at(-1);
  if (!last || last.d === undefined || last.e === undefined) return null;
  // Standing or without a signal: the pace from before is no longer true.
  if (elapsed - last.e > 20_000) return null;
  for (let index = points.length - 1; index > 0; index--) {
    const from = points[index - 1];
    const metres = last.d - from.d!;
    if (metres >= 200 || index === 1)
      return metres >= 50 ? ((last.e - from.e!) / metres) * 1000 : null;
  }
  return null;
}

/** Milliseconds per kilometre, or null while there is too little to say. */
export function averagePace(run: { distance_m: number; duration_ms: number }): number | null {
  return run.distance_m >= 20 && run.duration_ms > 0
    ? (run.duration_ms / run.distance_m) * 1000
    : null;
}

/** 5:07, or a dash as long as there is no pace (or one slower than any walk). */
export function formatPace(pace: number | null): string {
  if (pace === null || !Number.isFinite(pace) || pace >= 3_600_000) return "–";
  const seconds = Math.round(pace / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
export function formatRunTime(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  return `${hours ? `${hours}:` : ""}${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * How long this distance takes at the pace of the last five longer runs, in milliseconds. Null
 * without such a run: a guess about someone who has never run here would be made up.
 */
export function expectedTime(runs: RunSummary[], km: number): number | null {
  const known = runs.filter((run) => run.distance_m >= 1000 && run.duration_ms > 0).slice(0, 5);
  const metres = known.reduce((sum, run) => sum + run.distance_m, 0);
  const ms = known.reduce((sum, run) => sum + run.duration_ms, 0);
  return metres && km > 0 ? (ms / metres) * km * 1000 : null;
}
/** "29 Minuten", "1 Std. 2 Min.": rounded, because it is an estimate. */
export function roughTime(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return minutes === 1 ? "1 Minute" : `${minutes} Minuten`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} Std.${rest ? ` ${rest} Min.` : ""}`;
}

export type RunWeek = { start: Date; metres: number; ms: number; runs: number };

/** The last `count` weeks from Monday to Sunday, the current one last. */
export function runWeeks(runs: RunSummary[], count = 8, now = new Date()): RunWeek[] {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const weeks = Array.from({ length: count }, (_, index) => {
    const start = new Date(monday);
    start.setDate(start.getDate() - 7 * (count - 1 - index));
    return { start, metres: 0, ms: 0, runs: 0 };
  });
  for (const run of runs) {
    const at = new Date(run.created_at);
    const week = weeks.filter(({ start }) => at >= start).at(-1);
    if (!week) continue;
    week.metres += run.distance_m;
    week.ms += run.duration_ms;
    week.runs += 1;
  }
  return weeks;
}

export type RunBests = { farthest: RunSummary | null; fastest: RunSummary | null };

/** Bests of the runs given. A pace over a few metres would beat every real run. */
export function runBests(runs: RunSummary[]): RunBests {
  const best = (list: RunSummary[], better: (a: RunSummary, b: RunSummary) => boolean) =>
    list.reduce<RunSummary | null>((top, run) => (!top || better(run, top) ? run : top), null);
  const pace = (run: RunSummary) => run.duration_ms / run.distance_m;
  return {
    farthest: best(runs, (a, b) => a.distance_m > b.distance_m),
    fastest: best(
      runs.filter((run) => run.distance_m >= 1000 && run.duration_ms > 0),
      (a, b) => pace(a) < pace(b),
    ),
  };
}

export type RunDrawing = {
  width: number;
  height: number;
  /** One line for each piece of the route. */
  lines: string[];
  start: { x: number; y: number };
  end: { x: number; y: number };
  marks: { km: number; x: number; y: number }[];
  /** Pixels for one metre. */
  scale: number;
};

/** The route as lines, north up and true to scale. A flat route gets a flat box, up to `height`. */
export function drawRoute(
  points: RunPoint[],
  { width, height: most, padding }: { width: number; height: number; padding: number },
): RunDrawing | null {
  if (points.length < 2) return null;
  const origin = points[0];
  // One scale for the whole route: the middle latitude keeps the shape true.
  const lats = points.map((point) => point.lat);
  const cos = Math.cos(((Math.min(...lats) + Math.max(...lats)) / 2) * RAD);
  const flat = points.map((point) => ({
    x: (point.lon - origin.lon) * RAD * RADIUS * cos,
    y: -(point.lat - origin.lat) * RAD * RADIUS,
  }));
  const xs = flat.map((point) => point.x);
  const ys = flat.map((point) => point.y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const wide = Math.max(...xs) - left;
  const high = Math.max(...ys) - top;
  if (Math.max(wide, high) < 5) return null;
  // A run of a few metres is not blown up to the size of a real one.
  const scale = Math.min(
    (width - 2 * padding) / Math.max(wide, 1),
    (most - 2 * padding) / Math.max(high, 1),
    1.5,
  );
  const height = Math.round(Math.max(high * scale + 2 * padding, most * 0.4));
  const shiftX = (width - wide * scale) / 2;
  const shiftY = (height - high * scale) / 2;
  const place = ({ x, y }: { x: number; y: number }) => ({
    x: Math.round(((x - left) * scale + shiftX) * 10) / 10,
    y: Math.round(((y - top) * scale + shiftY) * 10) / 10,
  });
  const placed = flat.map(place);
  const lines: string[] = [];
  placed.forEach(({ x, y }, index) => {
    if (!index || points[index].s) lines.push(`M${x} ${y}`);
    else lines[lines.length - 1] += `L${x} ${y}`;
  });
  const marks: RunDrawing["marks"] = [];
  let km = 1;
  for (let index = 1; index < points.length; index++) {
    const from = points[index - 1].d;
    const to = points[index].d;
    while (from !== undefined && to !== undefined && to > from && to >= km * 1000) {
      const share = (km * 1000 - from) / (to - from);
      const x = placed[index - 1].x + share * (placed[index].x - placed[index - 1].x);
      const y = placed[index - 1].y + share * (placed[index].y - placed[index - 1].y);
      marks.push({ km, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
      km += 1;
    }
  }
  return { width, height, lines, start: placed[0], end: placed.at(-1)!, marks, scale };
}

/** A round length for the scale under the route, at most a third of its width. */
export function scaleBar(drawing: RunDrawing): { metres: number; pixels: number } {
  const most = drawing.width / 3 / drawing.scale;
  const steps = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000];
  const metres = steps.filter((step) => step <= most).at(-1) ?? steps[0];
  return { metres, pixels: metres * drawing.scale };
}
